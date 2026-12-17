import { isBanned, isSharedDevice } from "@wafferli/core";
import { getPrisma, type User } from "@wafferli/db";
import type {
  AuthTokens,
  AuthUser,
  changePasswordSchema,
  loginSchema,
  registerSchema,
} from "@wafferli/shared";
import type { z } from "zod";
import { isUniqueViolation } from "@/server/db-errors";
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
import { createSession, revokeUserSessions } from "./sessions";
import { hashToken } from "./tokens";

export function toAuthUser(user: User): AuthUser {
  const { id, firstName, phone, role, mustChangePassword } = user;
  return { id, firstName, phone, role, mustChangePassword };
}

export async function registerAccount(
  input: z.output<typeof registerSchema>,
  client: ClientInfo,
): Promise<User> {
  const { firstName, phone, password, inviteToken } = input;
  await enforceRateLimit(RATE_LIMITS.registerIp, client.ip);
  if (client.hasDeviceId) await enforceRateLimit(RATE_LIMITS.registerDevice, client.deviceId);
  await enforceRateLimit(RATE_LIMITS.registerPhone, phone);

  const passwordHash = await hashPassword(password);
  try {
    return await getPrisma().$transaction(async (tx) => {
      if (inviteToken) {
        // Conditional update: the same link cannot be used twice, even at the same moment.
        const now = new Date();
        const { count } = await tx.invite.updateMany({
          where: {
            tokenHash: hashToken(inviteToken),
            usedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          data: { usedAt: now },
        });
        if (count !== 1) throw new ApiError("INVITE_INVALID");
      }
      const user = await tx.user.create({
        data: { firstName, phone, passwordHash, role: inviteToken ? "STORE_OWNER" : "CUSTOMER" },
      });
      if (inviteToken) {
        await tx.invite.update({
          where: { tokenHash: hashToken(inviteToken) },
          data: { usedById: user.id },
        });
      }
      return user;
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
      ? await checkAdminPassword(account, input.password, client.ip)
      : await checkPassword(input.phone, account, input.password, client);

  if (!account || !valid) throw new ApiError("INVALID_CREDENTIALS");
  // Only after the right password, so the answer reveals nothing to a stranger.
  if (isBanned(account, new Date())) throw new ApiError("ACCOUNT_BANNED");
  return account;
}

/**
 * Customers, stores and unknown phones: 5 failures in 15 minutes per phone and
 * per device, and a loose limit per IP.
 */
async function checkPassword(
  phone: string,
  account: User | null,
  password: string,
  client: ClientInfo,
) {
  const limiter = getRateLimiter();
  const failures = [
    { rule: RATE_LIMITS.loginIp, key: client.ip },
    ...(client.hasDeviceId ? [{ rule: RATE_LIMITS.loginDevice, key: client.deviceId }] : []),
  ];
  for (const { rule, key } of failures) {
    const state = await limiter.peek(rule, key);
    if (!state.allowed) throw tooManyRequests(state.retryAfterSeconds);
  }
  // Counted before checking the password, so parallel guesses cannot slip past.
  await enforceRateLimit(RATE_LIMITS.loginPhone, phone);

  const valid = await verifyPassword(account?.passwordHash ?? null, password);
  if (valid) await limiter.reset(RATE_LIMITS.loginPhone, phone);
  else await Promise.all(failures.map(({ rule, key }) => limiter.hit(rule, key)));
  return valid;
}

/**
 * Admins: the third failure locks this account for this IP only, so a stranger
 * who knows the phone number cannot lock the admin out.
 */
async function checkAdminPassword(admin: User, password: string, ip: string) {
  const limiter = getRateLimiter();
  const key = `${admin.id}:${ip}`;
  const lockKey = `admin:${key}`;
  const lockedFor = await limiter.lockedFor(lockKey);
  if (lockedFor > 0) throw tooManyRequests(lockedFor);

  const attempt = await limiter.hit(RATE_LIMITS.loginAdmin, key);
  if (!attempt.allowed) throw tooManyRequests(attempt.retryAfterSeconds);

  if (await verifyPassword(admin.passwordHash, password)) {
    await limiter.reset(RATE_LIMITS.loginAdmin, key);
    return true;
  }
  if (attempt.remaining === RATE_LIMITS.loginAdmin.limit - 1) {
    // The first failure from this IP, so this counts IPs rather than attempts.
    const ips = await limiter.hit(RATE_LIMITS.loginAdminIps, admin.id);
    if (ips.allowed && ips.remaining === 0) {
      await alertAdmin("تنبيه: محاولات دخول غلط على حساب أدمن من أكتر من مكان. الحساب مو مقفول.");
    }
  }
  if (attempt.remaining === 0) {
    await limiter.lock(lockKey, ADMIN_LOCK_SECONDS);
    await limiter.reset(RATE_LIMITS.loginAdmin, key);
    await alertAdmin("تنبيه: 3 محاولات دخول غلط على حساب أدمن. انقفل الدخول من هالمكان 15 دقيقة.");
  }
  return false;
}

/**
 * Ends every session of the user, including a thief's, and opens a new one for
 * the caller. Also the way out of a temporary password (`mustChangePassword`).
 */
export async function changePassword(
  userId: string,
  input: z.output<typeof changePasswordSchema>,
  client: ClientInfo,
): Promise<{ user: User; tokens: AuthTokens }> {
  const prisma = getPrisma();
  await enforceRateLimit(RATE_LIMITS.changePassword, userId);
  const { passwordHash: oldHash } = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(oldHash, input.currentPassword))) {
    throw new ApiError("WRONG_PASSWORD");
  }
  await getRateLimiter().reset(RATE_LIMITS.changePassword, userId);

  const passwordHash = await hashPassword(input.newPassword);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false },
    });
    await revokeUserSessions(userId, tx);
    return { user, tokens: await createSession({ userId, role: user.role, ...client }, tx) };
  });
}

/**
 * Remembers which app version runs on which device; push tokens are added later.
 * Recorded at every sign-up and sign-in. When a device gets a second account,
 * the admin is alerted: several accounts on one phone are a hint, never a ban.
 */
export async function recordDevice(userId: string, client: ClientInfo): Promise<void> {
  if (!client.isApp || !client.hasDeviceId) return;
  const { deviceId, appVersion } = client;
  const prisma = getPrisma();
  const [known, users] = await Promise.all([
    prisma.device.findUnique({
      where: { userId_deviceId: { userId, deviceId } },
      select: { id: true },
    }),
    prisma.device.findMany({ where: { deviceId }, select: { userId: true }, take: 20 }),
  ]);
  await prisma.device.upsert({
    where: { userId_deviceId: { userId, deviceId } },
    update: { appVersion, lastSeenAt: new Date() },
    create: { userId, deviceId, appVersion, platform: "ANDROID" },
  });
  const accounts = [...users.map((device) => device.userId), userId];
  if (!known && isSharedDevice(accounts)) {
    await alertAdmin(
      `تنبيه: ${new Set(accounts).size} حسابات على نفس الجهاز. آخر حساب: ${userId}. هاد تنبيه بس، ما في حظر.`,
    );
  }
}
