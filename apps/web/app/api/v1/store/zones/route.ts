import { deliverySchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { getStoreSettings, replaceDelivery } from "@/server/store/settings";

export const PUT = route(async (request) => {
  const store = await requireStore(request);
  await replaceDelivery(store, await parseBody(request, deliverySchema));
  return ok(await getStoreSettings(await requireStore(request)));
});
