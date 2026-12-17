import { offerReviewQuerySchema } from "@wafferli/shared";
import { listOffersToReview } from "@/server/admin/offer-review";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseQuery, route } from "@/server/http/route";

export const GET = route(async (request) => {
  await requireAuth(request, ["ADMIN"]);
  const { offers, meta } = await listOffersToReview(parseQuery(request, offerReviewQuerySchema));
  return ok(offers, { meta });
});
