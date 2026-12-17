import { idSchema } from "@wafferli/shared";
import { getClientIp } from "@/server/auth/client";
import { getStoreDetails } from "@/server/catalog/details";
import { optionalCustomer } from "@/server/customer/viewer";
import { okCached } from "@/server/http/cache";
import { route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** The store page, with its first offers. A customer's token adds follow and loyalty. */
export const GET = route(async (request, context: RouteContext<"/api/v1/public/stores/[id]">) => {
  await enforceRateLimit(RATE_LIMITS.publicIp, getClientIp(request));
  const id = idSchema.parse((await context.params).id);
  const viewer = await optionalCustomer(request);
  const store = await getStoreDetails(id, new Date(), viewer?.userId ?? null);
  return okCached(request, store, { personal: viewer !== null });
});
