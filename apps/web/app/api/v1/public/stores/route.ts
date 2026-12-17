import { normalizeArabic } from "@wafferli/core";
import { storeListQuerySchema } from "@wafferli/shared";
import { getClientIp } from "@/server/auth/client";
import { findStores } from "@/server/catalog/stores";
import { followedStoreIds, optionalCustomer } from "@/server/customer/viewer";
import { okCached } from "@/server/http/cache";
import { parseQuery, route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** The stores tab: "كل المحلات (7)" with its filters. */
export const GET = route(async (request) => {
  await enforceRateLimit(RATE_LIMITS.publicIp, getClientIp(request));
  const query = parseQuery(request, storeListQuerySchema);
  const viewer = await optionalCustomer(request);
  const search = query.q ? normalizeArabic(query.q).toLowerCase() : "";
  const page = await findStores(
    {
      now: new Date(),
      search: search || undefined,
      categoryId: query.category,
      openNow: query.openNow,
      deliversTo: query.deliversTo,
    },
    query,
    viewer ? (ids) => followedStoreIds(viewer.userId, ids) : undefined,
  );
  return okCached(request, page.items, {
    meta: { nextCursor: page.nextCursor, total: page.total },
    personal: viewer !== null,
  });
});
