import { updateAdminStoreSchema } from "@wafferli/shared";
import { getStore, setTrusted } from "@/server/admin/stores";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";

type Context = RouteContext<"/api/v1/admin/stores/[id]">;

export const GET = route(async (request, context: Context) => {
  await requireAuth(request, ["ADMIN"]);
  return ok(await getStore((await context.params).id));
});

export const PATCH = route(async (request, context: Context) => {
  const { userId } = await requireAuth(request, ["ADMIN"]);
  const { trusted } = await parseBody(request, updateAdminStoreSchema);
  const { id } = await context.params;
  await setTrusted(userId, id, trusted);
  return ok(await getStore(id));
});
