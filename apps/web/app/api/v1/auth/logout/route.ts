import { clearAuthCookies } from "@/server/auth/cookies";
import { readRefreshToken } from "@/server/auth/refresh-token";
import { revokeSession } from "@/server/auth/sessions";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";

export const POST = route(async (request) => {
  const { token } = await readRefreshToken(request);
  if (token) await revokeSession(token);
  const response = ok(null);
  clearAuthCookies(response);
  return response;
});
