import "server-only";
import { getPrisma } from "@wafferli/db";
import type { AuthUser, UserRole } from "@wafferli/shared";
import { cookies } from "next/headers";
import { toAuthUser } from "./accounts";
import { ACCESS_COOKIE } from "./cookies";
import { verifyAccessToken } from "./tokens";

/**
 * Who opened this panel page. proxy.ts already checked the cookie; this reads
 * the account, so that the page can greet it and ask for a new password.
 * The API checks everything again on each request.
 */
export async function getPanelUser(role: UserRole): Promise<AuthUser | null> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const claims = token ? await verifyAccessToken(token) : null;
  if (!claims) return null;
  const user = await getPrisma().user.findUnique({ where: { id: claims.userId } });
  return user && !user.deletedAt && user.role === role ? toAuthUser(user) : null;
}
