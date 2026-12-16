import { registerSchema } from "@wafferli/shared";
import { recordDevice, registerAccount, toAuthUser } from "@/server/auth/accounts";
import { getClientInfo } from "@/server/auth/client";
import { assertSameOrigin } from "@/server/auth/csrf";
import { respondWithSession } from "@/server/auth/respond";
import { createSession } from "@/server/auth/sessions";
import { parseBody, route } from "@/server/http/route";

export const POST = route(async (request) => {
  const client = getClientInfo(request);
  if (!client.isApp) assertSameOrigin(request);

  const user = await registerAccount(await parseBody(request, registerSchema), client);
  const tokens = await createSession({ userId: user.id, role: user.role, ...client });
  await recordDevice(user.id, client);
  return respondWithSession(toAuthUser(user), tokens, { inBody: client.isApp, status: 201 });
});
