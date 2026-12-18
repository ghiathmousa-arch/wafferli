import { homeQuerySchema } from "@wafferli/shared";
import { getClientIp } from "@/server/auth/client";
import { getHome } from "@/server/catalog/home";
import { okCached } from "@/server/http/cache";
import { parseQuery, route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** The whole home screen in one request. The same for everybody, so it is cached. */
export const GET = route(async (request) => {
  await enforceRateLimit(RATE_LIMITS.publicIp, getClientIp(request));
  const { category } = parseQuery(request, homeQuerySchema);
  return okCached(request, await getHome(new Date(), category), { personal: false });
});
