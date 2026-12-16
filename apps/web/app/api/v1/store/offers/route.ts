import { createOfferSchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { createOffer } from "@/server/store/offers";

export const POST = route(async (request) => {
  const { brand } = await requireStore(request);
  const input = await parseBody(request, createOfferSchema);
  return ok(await createOffer(brand.id, input), { status: 201 });
});
