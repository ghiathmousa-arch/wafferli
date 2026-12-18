import { searchQuerySchema } from "@wafferli/shared";
import { getClientIp } from "@/server/auth/client";
import { search } from "@/server/catalog/search";
import { optionalCustomer } from "@/server/customer/viewer";
import { okCached } from "@/server/http/cache";
import { parseQuery, route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** Offers and stores; `type` picks the tab whose items come back. */
export const GET = route(async (request) => {
  await enforceRateLimit(RATE_LIMITS.publicIp, getClientIp(request));
  const query = parseQuery(request, searchQuerySchema);
  const viewer = query.type === "stores" ? await optionalCustomer(request) : null;
  const { counts, items, nextCursor } = await search(query, new Date(), viewer?.userId ?? null);
  return okCached(request, { counts, items }, { meta: { nextCursor }, personal: viewer !== null });
});
