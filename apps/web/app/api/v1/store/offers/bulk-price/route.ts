import { bulkPriceSchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { changePricesInBulk } from "@/server/store/bulk-price";
import { requireStore } from "@/server/store/current-store";

export const POST = route(async (request) => {
  const store = await requireStore(request);
  return ok(await changePricesInBulk(store, await parseBody(request, bulkPriceSchema)));
});
