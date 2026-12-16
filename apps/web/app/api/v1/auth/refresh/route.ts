import { getPrisma } from "@wafferli/db";
import { toAuthUser } from "@/server/auth/accounts";
import { clearAuthCookies } from "@/server/auth/cookies";
import { readRefreshToken } from "@/server/auth/refresh-token";
import { respondWithSession } from "@/server/auth/respond";
import { rotateSession } from "@/server/auth/sessions";
import { ApiError } from "@/server/http/api-error";
import { fail } from "@/server/http/respond";
import { route } from "@/server/http/route";

export const POST = route(async (request) => {
  const { token, fromBody } = await readRefreshToken(request);
  if (!token) throw new ApiError("UNAUTHENTICATED");
  try {
    const { userId, tokens } = await rotateSession(token);
    const user = await getPrisma().user.findUniqueOrThrow({ where: { id: userId } });
    return respondWithSession(toAuthUser(user), tokens, { inBody: fromBody });
  } catch (error) {
    if (!(error instanceof ApiError) || fromBody) throw error;
    const response = fail(error);
    clearAuthCookies(response);
    return response;
  }
});
