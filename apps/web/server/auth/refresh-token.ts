import { refreshSchema } from "@wafferli/shared";
import type { NextRequest } from "next/server";
import { parseBody } from "@/server/http/route";
import { REFRESH_COOKIE } from "./cookies";
import { assertCsrf } from "./csrf";

/**
 * A token that came in a cookie is only ever answered with cookies. Otherwise a
 * script on the page could trade the HttpOnly cookie for readable tokens.
 */
export async function readRefreshToken(
  request: NextRequest,
): Promise<{ token: string | undefined; fromBody: boolean }> {
  const cookie = request.cookies.get(REFRESH_COOKIE)?.value;
  if (cookie) {
    assertCsrf(request);
    return { token: cookie, fromBody: false };
  }
  const { refreshToken } = await parseBody(request, refreshSchema);
  return { token: refreshToken, fromBody: true };
}
