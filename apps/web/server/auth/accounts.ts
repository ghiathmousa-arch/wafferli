import { isBanned } from "@wafferli/core";
import { getPrisma, Prisma, type User } from "@wafferli/db";
import type { AuthUser, loginSchema, registerSchema } from "@wafferli/shared";
import type { z } from "zod";
import { ApiError } from "@/server/http/api-error";
import { alertAdmin } from "@/server/notify/telegram";
import {
  ADMIN_LOCK_SECONDS,
  enforceRateLimit,
  getRateLimiter,
  RATE_LIMITS,
  tooManyRequests,
} from "@/server/rate-limit";
import type { ClientInfo } from "./client";
import { hashPassword, verifyPassword } from "./password";
import { hashToken } from "./tokens";

export function toAuthUser(user: User): AuthUser {
  const { id, firstName, phone, role, mustChangePassword } = user;
  return { id, firstName, phone, role, mustChangePassword };
}

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

export async function registerAccount(
  input: z.output<typeof registerSchema>,
  client: ClientInfo,
): Promise<User> {
  await enforceRateLimit(RATE_LIMITS.registerIp, client.ip);
  if (client.hasDeviceId) await enforceRateLimit(RATE_LIMITS.registerDevice, client.deviceId);

  const { firstName, phone, password, inviteToken } = input;
  const passwordHash = await hashPassword(password);
  try {
    return await getPrisma().$transaction(async (tx) => {
      if (inviteToken) {
        // Conditional update: the same link cannot be used twice, even at the same moment.
        const now = new Date();
        const { count } = await tx.invite.updateMany({
          where: { tokenHash: hashToken(inviteToken), usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
        if (count !== 1) throw new ApiError("INVITE_INVALID");
      }
      return tx.user.create({
        data: { firstName, phone, passwordHash, role: inviteToken ? "STORE_OWNER" : "CUSTOMER" },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ApiError("PHONE_TAKEN");
    throw error;
  }
}

export async function verifyLogin(
  input: z.output<typeof loginSchema>,
  client: ClientInfo,
): Promise<User> {
  const user = await getPrisma().user.findUnique({ where: { phone: input.phone } });
  const account = user?.deletedAt ? null : user;

  const valid =
    account?.role === "ADMIN"
      ? await checkAdminPassword(account, input.password)
      : await checkPassword(input.phone, account, input.password, client.ip);

  if (!account || !valid) throw new ApiError("INVALID_CREDENTIALS");
  // Only after the right password, so the answer reveals nothing to a stranger.
  if (isBanned(account, new Date())) throw new ApiError("ACCOUNT_BANNED");
  return account;
}

/** Customers, stores and unknown phones: 5 failures in 15 minutes per phone and per IP. */
async function checkPassword(phone: string, account: User | null, password: string, ip: string) {
  const limiter = getRateLimiter();
  const byIp = await limiter.peek(RATE_LIMITS.loginIp, ip);
  if (!byIp.allowed) throw tooManyRequests(byIp.retryAfterSeconds);
  // Counted before checking the password, so parallel guesses cannot slip past.
  await enforceRateLimit(RATE_LIMITS.loginPhone, phone);

  const valid = await verifyPassword(account?.passwordHash ?? null, password);
  if (valid) await limiter.reset(RATE_LIMITS.loginPhone, phone);
  else await limiter.hit(RATE_LIMITS.loginIp, ip);
  return valid;
}

/** Admins: the third failure locks the account for 5 minutes and raises an alert. */
async function checkAdminPassword(admin: User, password: string) {
  const limiter = getRateLimiter();
  const lockKey = `admin:${admin.id}`;
  const lockedFor = await limiter.lockedFor(lockKey);
  if (lockedFor > 0) throw tooManyRequests(lockedFor);

  const attempt = await limiter.hit(RATE_LIMITS.loginAdmin, admin.id);
  if (!attempt.allowed) throw tooManyRequests(attempt.retryAfterSeconds);

  if (await verifyPassword(admin.passwordHash, password)) {
    await limiter.reset(RATE_LIMITS.loginAdmin, admin.id);
    return true;
  }
  if (attempt.remaining === 0) {
    await limiter.lock(lockKey, ADMIN_LOCK_SECONDS);
    await limiter.reset(RATE_LIMITS.loginAdmin, admin.id);
    await alertAdmin("تنبيه: 3 محاولات دخول غلط على حساب أدمن. الحساب مقفول 5 دقايق.");
  }
  return false;
}

/** Remembers which app version runs on which device; push tokens are added later. */
export async function recordDevice(userId: string, client: ClientInfo): Promise<void> {
  if (!client.isApp || !client.hasDeviceId) return;
  const { deviceId, appVersion } = client;
  await getPrisma().device.upsert({
    where: { userId_deviceId: { userId, deviceId } },
    update: { appVersion, lastSeenAt: new Date() },
    create: { userId, deviceId, appVersion, platform: "ANDROID" },
  });
}
