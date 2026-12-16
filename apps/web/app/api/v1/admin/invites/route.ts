import { createInviteSchema, pageSchema } from "@wafferli/shared";
import { createInvite, listInvites } from "@/server/admin/invites";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, parseQuery, route } from "@/server/http/route";

export const GET = route(async (request) => {
  await requireAuth(request, ["ADMIN"]);
  const { invites, meta } = await listInvites(parseQuery(request, pageSchema));
  return ok(invites, { meta });
});

/** The answer holds the invite token; it cannot be read again later. */
export const POST = route(async (request) => {
  const { userId } = await requireAuth(request, ["ADMIN"]);
  const { note } = await parseBody(request, createInviteSchema);
  return ok(await createInvite(userId, note), { status: 201 });
});
