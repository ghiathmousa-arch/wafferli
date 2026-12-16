import { adminStoresQuerySchema } from "@wafferli/shared";
import { listStores } from "@/server/admin/stores";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseQuery, route } from "@/server/http/route";

export const GET = route(async (request) => {
  await requireAuth(request, ["ADMIN"]);
  const { items, meta } = await listStores(parseQuery(request, adminStoresQuerySchema));
  return ok(items, { meta });
});
