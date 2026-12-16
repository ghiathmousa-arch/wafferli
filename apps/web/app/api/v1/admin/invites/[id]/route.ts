import { revokeInvite } from "@/server/admin/invites";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";

export const DELETE = route(
  async (request, context: RouteContext<"/api/v1/admin/invites/[id]">) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    await revokeInvite(userId, (await context.params).id);
    return ok(null);
  },
);
