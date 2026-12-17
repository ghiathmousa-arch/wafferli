import { inviteTokenSchema } from "@wafferli/shared";
import { readInvite } from "@/server/admin/invites";
import { getClientIp } from "@/server/auth/client";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** A POST, so that the token is never written into an access log. Changes nothing. */
export const POST = route(async (request) => {
  await enforceRateLimit(RATE_LIMITS.publicIp, getClientIp(request));
  const { token } = await parseBody(request, inviteTokenSchema);
  return ok(await readInvite(token));
});
