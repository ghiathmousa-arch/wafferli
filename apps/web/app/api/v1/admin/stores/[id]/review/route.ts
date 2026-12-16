import { reviewStoreSchema } from "@wafferli/shared";
import { reviewStore } from "@/server/admin/stores";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";

export const POST = route(
  async (request, context: RouteContext<"/api/v1/admin/stores/[id]/review">) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    const input = await parseBody(request, reviewStoreSchema);
    await reviewStore(userId, (await context.params).id, input);
    return ok(null);
  },
);
