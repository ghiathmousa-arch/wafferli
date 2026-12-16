import { isBanned } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import type { AuthTokens } from "@wafferli/shared";
import { ApiError } from "@/server/http/api-error";
import { hashToken, randomToken, REFRESH_TOKEN_SECONDS, signAccessToken } from "./tokens";

interface SessionOwner {
  userId: string;
  deviceId: string;
  userAgent: string | null;
}

async function insertSession(db: Prisma.TransactionClient, owner: SessionOwner): Promise<string> {
  const refreshToken = randomToken();
  await db.session.create({
    data: {
      userId: owner.userId,
      deviceId: owner.deviceId,
      userAgent: owner.userAgent,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_SECONDS * 1000),
    },
  });
  return refreshToken;
}

export async function createSession(owner: SessionOwner): Promise<AuthTokens> {
  // Signed first: a missing JWT_SECRET must not leave a session behind.
  const accessToken = await signAccessToken(owner.userId);
  return { accessToken, refreshToken: await insertSession(getPrisma(), owner) };
}

/**
 * Exchanges a refresh token for a new pair. Each token works once: seeing a
 * used one again means somebody copied it, so every session of that device ends.
 */
export async function rotateSession(
  refreshToken: string,
): Promise<{ userId: string; tokens: AuthTokens }> {
  const prisma = getPrisma();
  const session = await prisma.session.findUnique({
    where: { refreshTokenHash: hashToken(refreshToken) },
    include: { user: { select: { status: true, bannedUntil: true, deletedAt: true } } },
  });
  if (!session) throw new ApiError("SESSION_EXPIRED");

  const { userId, deviceId, userAgent, user } = session;
  if (session.revokedAt) return refuseReusedToken(userId, deviceId);
  if (session.expiresAt <= new Date() || user.deletedAt) throw new ApiError("SESSION_EXPIRED");
  if (isBanned(user, new Date())) {
    await revokeUserSessions(userId);
    throw new ApiError("ACCOUNT_BANNED");
  }

  const accessToken = await signAccessToken(userId);
  const next = await prisma.$transaction(async (tx) => {
    // Conditional, so that of two simultaneous requests only one wins.
    const { count } = await tx.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count === 1 ? insertSession(tx, { userId, deviceId, userAgent }) : null;
  });
  if (next === null) return refuseReusedToken(userId, deviceId);
  return { userId, tokens: { accessToken, refreshToken: next } };
}

async function refuseReusedToken(userId: string, deviceId: string): Promise<never> {
  console.warn(JSON.stringify({ level: "warn", message: "refresh token reuse", userId }));
  await getPrisma().session.updateMany({
    where: { userId, deviceId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  throw new ApiError("SESSION_EXPIRED");
}

/** Sign-out. Unknown tokens are ignored, so repeating it is harmless. */
export async function revokeSession(refreshToken: string): Promise<void> {
  await getPrisma().session.updateMany({
    where: { refreshTokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** For bans and password resets. */
export async function revokeUserSessions(userId: string): Promise<void> {
  await getPrisma().session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
