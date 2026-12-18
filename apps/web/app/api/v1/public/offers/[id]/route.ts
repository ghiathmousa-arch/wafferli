import { idSchema } from "@wafferli/shared";
import { getClientIp } from "@/server/auth/client";
import { getOfferDetails } from "@/server/catalog/details";
import { optionalCustomer } from "@/server/customer/viewer";
import { okCached } from "@/server/http/cache";
import { route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** With a customer's token, the answer also holds their follow state and loyalty here. */
export const GET = route(async (request, context: RouteContext<"/api/v1/public/offers/[id]">) => {
  await enforceRateLimit(RATE_LIMITS.publicIp, getClientIp(request));
  const id = idSchema.parse((await context.params).id);
  const viewer = await optionalCustomer(request);
  const offer = await getOfferDetails(id, new Date(), viewer?.userId ?? null);
  return okCached(request, offer, { personal: viewer !== null });
});
