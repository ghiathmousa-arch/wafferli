import { isBanned } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import type { AuthTokens, UserRole } from "@wafferli/shared";
import { ApiError } from "@/server/http/api-error";
import {
  hashToken,
  nextRefreshToken,
  randomToken,
  REFRESH_TOKEN_SECONDS,
  signAccessToken,
} from "./tokens";

/**
 * How long a used refresh token still answers with the pair it was exchanged
 * for. Covers a lost response on a bad connection and two open browser tabs.
 */
export const REFRESH_GRACE_SECONDS = 30;

export interface SessionOwner {
  userId: string;
  deviceId: string;
  userAgent: string | null;
}

async function insertSession(
  db: Prisma.TransactionClient,
  { userId, deviceId, userAgent }: SessionOwner,
  refreshToken: string,
): Promise<void> {
  await db.session.create({
    data: {
      userId,
      deviceId,
      userAgent,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_SECONDS * 1000),
    },
  });
}

export async function createSession(
  owner: SessionOwner & { role: UserRole },
  db: Prisma.TransactionClient = getPrisma(),
): Promise<AuthTokens> {
  // Signed first: a missing JWT_SECRET must not leave a session behind.
  const tokens = { accessToken: await signAccessToken(owner), refreshToken: randomToken() };
  await insertSession(db, owner, tokens.refreshToken);
  return tokens;
}

const findSession = (refreshToken: string) =>
  getPrisma().session.findUnique({
    where: { refreshTokenHash: hashToken(refreshToken) },
    include: { user: { select: { role: true, status: true, bannedUntil: true, deletedAt: true } } },
  });
type StoredSession = NonNullable<Awaited<ReturnType<typeof findSession>>>;

interface Rotation {
  userId: string;
  tokens: AuthTokens;
}

/**
 * Exchanges a refresh token for a new pair. Each token works once. Using it
 * again within REFRESH_GRACE_SECONDS repeats the same answer; later it means
 * somebody copied it, so every session of that device ends.
 */
export async function rotateSession(refreshToken: string): Promise<Rotation> {
  const session = await findSession(refreshToken);
  if (!session) throw new ApiError("SESSION_EXPIRED");
  if (session.revokedAt) return repeatRotation(session, session.revokedAt, refreshToken);
  await assertUsable(session);

  const rotatedAt = new Date();
  const tokens = {
    accessToken: await signAccessToken(
      { userId: session.userId, role: session.user.role },
      rotatedAt,
    ),
    refreshToken: nextRefreshToken(refreshToken),
  };
  const won = await getPrisma().$transaction(async (tx) => {
    // Conditional, so that of two simultaneous requests only one rotates.
    const { count } = await tx.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: rotatedAt },
    });
    if (count === 1) await insertSession(tx, session, tokens.refreshToken);
    return count === 1;
  });
  if (won) return { userId: session.userId, tokens };

  // The other request just rotated it (or signed out): answer like a repeat.
  const current = await findSession(refreshToken);
  if (!current?.revokedAt) throw new ApiError("SESSION_EXPIRED");
  return repeatRotation(current, current.revokedAt, refreshToken);
}

/**
 * The next token is derived from the old one, so the same pair can be rebuilt
 * without ever storing a readable token. If that pair was itself exchanged
 * meanwhile, this follows the chain to the one that is valid now.
 */
async function repeatRotation(
  used: StoredSession,
  usedAt: Date,
  refreshToken: string,
): Promise<Rotation> {
  if (Date.now() - usedAt.getTime() > REFRESH_GRACE_SECONDS * 1000) return refuseReuse(used);

  let token = refreshToken;
  let rotatedAt = usedAt;
  for (;;) {
    token = nextRefreshToken(token);
    const session = await findSession(token);
    // Ended by a sign-out or a theft alarm rather than by a rotation.
    if (!session) return refuseReuse(used);
    if (!session.revokedAt) {
      await assertUsable(session);
      const accessToken = await signAccessToken(
        { userId: session.userId, role: session.user.role },
        rotatedAt,
      );
      return { userId: session.userId, tokens: { accessToken, refreshToken: token } };
    }
    rotatedAt = session.revokedAt;
  }
}

async function assertUsable({ userId, expiresAt, user }: StoredSession): Promise<void> {
  if (expiresAt <= new Date() || user.deletedAt) throw new ApiError("SESSION_EXPIRED");
  if (isBanned(user, new Date())) {
    await revokeUserSessions(userId);
    throw new ApiError("ACCOUNT_BANNED");
  }
}

async function refuseReuse({ userId, deviceId }: StoredSession): Promise<never> {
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

/** For bans, password changes and password resets. */
export async function revokeUserSessions(
  userId: string,
  db: Prisma.TransactionClient = getPrisma(),
): Promise<void> {
  await db.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
