import { updateOfferSchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { deleteOffer, getOffer, updateOffer } from "@/server/store/offers";

type Context = RouteContext<"/api/v1/store/offers/[id]">;

export const GET = route(async (request, context: Context) => {
  const { brand } = await requireStore(request);
  return ok(await getOffer(brand.id, (await context.params).id));
});

export const PATCH = route(async (request, context: Context) => {
  const { brand } = await requireStore(request);
  const input = await parseBody(request, updateOfferSchema);
  return ok(await updateOffer(brand.id, (await context.params).id, input));
});

export const DELETE = route(async (request, context: Context) => {
  const { brand } = await requireStore(request);
  await deleteOffer(brand.id, (await context.params).id);
  return ok(null);
});
