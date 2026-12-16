import { reviewOfferSchema } from "@wafferli/shared";
import { reviewOffer } from "@/server/admin/offer-review";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";

export const POST = route(
  async (request, context: RouteContext<"/api/v1/admin/offers/[id]/review">) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    const input = await parseBody(request, reviewOfferSchema);
    await reviewOffer(userId, (await context.params).id, input);
    return ok(null);
  },
);
