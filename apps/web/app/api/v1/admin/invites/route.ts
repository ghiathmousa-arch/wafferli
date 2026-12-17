import { adminInvitesQuerySchema, createInviteSchema } from "@wafferli/shared";
import { createInvite, listInvites } from "@/server/admin/invites";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, parseQuery, route } from "@/server/http/route";

export const GET = route(async (request) => {
  await requireAuth(request, ["ADMIN"]);
  const { invites, meta } = await listInvites(parseQuery(request, adminInvitesQuerySchema));
  return ok(invites, { meta });
});

/** The answer holds the invite token; it cannot be read again later. */
export const POST = route(async (request) => {
  const { userId } = await requireAuth(request, ["ADMIN"]);
  const input = await parseBody(request, createInviteSchema);
  return ok(await createInvite(userId, input), { status: 201 });
});
