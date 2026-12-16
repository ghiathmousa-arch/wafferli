import { loginSchema } from "@wafferli/shared";
import { recordDevice, toAuthUser, verifyLogin } from "@/server/auth/accounts";
import { getClientInfo } from "@/server/auth/client";
import { assertSameOrigin } from "@/server/auth/csrf";
import { respondWithSession } from "@/server/auth/respond";
import { createSession } from "@/server/auth/sessions";
import { parseBody, route } from "@/server/http/route";

/** One route for the three roles; the panels check `user.role` in the answer. */
export const POST = route(async (request) => {
  const client = getClientInfo(request);
  if (!client.isApp) assertSameOrigin(request);

  const user = await verifyLogin(await parseBody(request, loginSchema), client);
  const tokens = await createSession({ userId: user.id, role: user.role, ...client });
  await recordDevice(user.id, client);
  return respondWithSession(toAuthUser(user), tokens, { inBody: client.isApp });
});
