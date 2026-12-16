import { createOfferSchema, storeOffersQuerySchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, parseQuery, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { createOffer, listOffers } from "@/server/store/offers";

export const GET = route(async (request) => {
  const { brand } = await requireStore(request);
  const { offers, meta } = await listOffers(brand.id, parseQuery(request, storeOffersQuerySchema));
  return ok(offers, { meta });
});

export const POST = route(async (request) => {
  const { brand } = await requireStore(request);
  const input = await parseBody(request, createOfferSchema);
  return ok(await createOffer(brand.id, input), { status: 201 });
});
