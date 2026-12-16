import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";

export const ACCESS_TOKEN_SECONDS = 15 * 60;
export const REFRESH_TOKEN_SECONDS = 30 * 24 * 60 * 60;

const ISSUER = "wafferli";
const ALGORITHM = "HS256";

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET is missing or shorter than 32 characters. See .env.example.");
  }
  return new TextEncoder().encode(secret);
}

/** Carries only the user id. Role and ban status are read from the database on every request. */
export function signAccessToken(userId: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_SECONDS}s`)
    .sign(getSecret());
}

/** The user id, or null when the token is invalid or expired. */
export async function verifyAccessToken(token: string): Promise<string | null> {
  const secret = getSecret();
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: ISSUER,
      algorithms: [ALGORITHM],
      requiredClaims: ["sub", "exp"],
    });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

/** For refresh tokens, invite links and CSRF tokens. */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** A fast hash is enough: these tokens are long and random, unlike passwords. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
