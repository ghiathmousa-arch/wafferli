import { changePasswordSchema, ROLES } from "@wafferli/shared";
import { changePassword, toAuthUser } from "@/server/auth/accounts";
import { getClientInfo } from "@/server/auth/client";
import { requireAuth } from "@/server/auth/guards";
import { respondWithSession } from "@/server/auth/respond";
import { parseBody, route } from "@/server/http/route";

/** The only route that works while the user still has a temporary password. */
export const POST = route(async (request) => {
  const auth = await requireAuth(request, ROLES, { allowTemporaryPassword: true });
  const input = await parseBody(request, changePasswordSchema);
  const { user, tokens } = await changePassword(auth.userId, input, getClientInfo(request));
  return respondWithSession(toAuthUser(user), tokens, { inBody: !auth.viaCookie });
});
