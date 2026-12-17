import { loyaltySchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { getLoyalty, saveLoyalty } from "@/server/store/loyalty";

/** null when the store never set up a program. */
export const GET = route(async (request) => {
  const { brand } = await requireStore(request);
  return ok(await getLoyalty(brand.id));
});

export const PUT = route(async (request) => {
  const store = await requireStore(request);
  return ok(await saveLoyalty(store, await parseBody(request, loyaltySchema)));
});
