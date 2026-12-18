import { offerListQuerySchema } from "@wafferli/shared";
import { getClientIp } from "@/server/auth/client";
import { loadOfferCards } from "@/server/catalog/cards";
import { sectionQuery } from "@/server/catalog/home";
import { findOfferIds } from "@/server/catalog/offer-query";
import { okCached } from "@/server/http/cache";
import { parseQuery, route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** "عرض الكل" of a home section, a category, or one store's offers; paged by cursor. */
export const GET = route(async (request) => {
  await enforceRateLimit(RATE_LIMITS.publicIp, getClientIp(request));
  const query = parseQuery(request, offerListQuerySchema);
  const now = new Date();
  const { filters, sort } = sectionQuery(query.section, now);
  const found = await findOfferIds(
    { ...filters, categoryId: query.category, brandId: query.store },
    sort,
    query,
  );
  return okCached(request, await loadOfferCards(found.ids, now), {
    meta: { nextCursor: found.nextCursor },
    personal: false,
  });
});
