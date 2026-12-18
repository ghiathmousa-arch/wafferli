import { idSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";
import { getCustomerOrder } from "@/server/orders/view";

/** One of the customer's own orders; anybody else's answers NOT_FOUND. */
export const GET = route(async (request, context: RouteContext<"/api/v1/me/orders/[id]">) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  const id = idSchema.parse((await context.params).id);
  return ok(await getCustomerOrder(userId, id));
});
