import { getStore } from "@/server/admin/stores";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";

export const GET = route(async (request, context: RouteContext<"/api/v1/admin/stores/[id]">) => {
  await requireAuth(request, ["ADMIN"]);
  return ok(await getStore((await context.params).id));
});
