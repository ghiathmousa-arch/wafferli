import { createHash, createHmac, randomBytes } from "node:crypto";
import { ROLES, type UserRole } from "@wafferli/shared";
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";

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

export interface AccessClaims {
  userId: string;
  role: UserRole;
}

const claimsSchema = z.object({ sub: z.string().min(1), role: z.enum(ROLES) });

/**
 * The role only tells proxy.ts which page to open. The API reads role and ban
 * status from the database on every request. The same input and time always
 * give the same token.
 */
export function signAccessToken(
  { userId, role }: AccessClaims,
  issuedAt: Date = new Date(),
): Promise<string> {
  const seconds = Math.floor(issuedAt.getTime() / 1000);
  return new SignJWT({ role })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setIssuedAt(seconds)
    .setExpirationTime(seconds + ACCESS_TOKEN_SECONDS)
    .sign(getSecret());
}

/** Who the token belongs to, or null when the token is invalid or expired. */
export async function verifyAccessToken(token: string): Promise<AccessClaims | null> {
  const secret = getSecret();
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: ISSUER,
      algorithms: [ALGORITHM],
      requiredClaims: ["sub", "exp"],
    });
    const { sub, role } = claimsSchema.parse(payload);
    return { userId: sub, role };
  } catch {
    return null;
  }
}

/** For refresh tokens, invite links and CSRF tokens. */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * The refresh token that replaces this one. Only the server can compute it, so
 * an old token does not give the next one away.
 */
export function nextRefreshToken(refreshToken: string): string {
  return createHmac("sha256", getSecret()).update(`refresh:${refreshToken}`).digest("base64url");
}

/** A fast hash is enough: these tokens are long and random, unlike passwords. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
