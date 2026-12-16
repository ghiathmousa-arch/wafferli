import { isBanned } from "@wafferli/core";
import { getPrisma, type Role } from "@wafferli/db";
import type { NextRequest } from "next/server";
import { ApiError } from "@/server/http/api-error";
import { ACCESS_COOKIE } from "./cookies";
import { assertCsrf } from "./csrf";
import { verifyAccessToken } from "./tokens";

export interface Auth {
  userId: string;
  role: Role;
  /** Signed in with the browser cookie, so an answer must never contain tokens. */
  viaCookie: boolean;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Who is calling, checked against the database so that a ban or a role change
 * works immediately. Requests that use the cookie also need the CSRF token.
 *
 * This is the role check only. Filter every query by owner too: see ownership.ts.
 */
export async function requireAuth(
  request: NextRequest,
  roles: readonly [Role, ...Role[]],
  options: { allowTemporaryPassword?: boolean } = {},
): Promise<Auth> {
  const bearer = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const token = bearer ?? request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) throw new ApiError("UNAUTHENTICATED");

  const claims = await verifyAccessToken(token);
  if (!claims) throw new ApiError("SESSION_EXPIRED");
  const { userId } = claims;
  if (!bearer && !SAFE_METHODS.has(request.method)) assertCsrf(request);

  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      status: true,
      bannedUntil: true,
      deletedAt: true,
      mustChangePassword: true,
    },
  });
  if (!user || user.deletedAt) throw new ApiError("UNAUTHENTICATED");
  if (isBanned(user, new Date())) throw new ApiError("ACCOUNT_BANNED");
  if (!roles.includes(user.role)) throw new ApiError("FORBIDDEN");
  if (user.mustChangePassword && !options.allowTemporaryPassword) {
    throw new ApiError("PASSWORD_CHANGE_REQUIRED");
  }
  return { userId, role: user.role, viaCookie: !bearer };
}
