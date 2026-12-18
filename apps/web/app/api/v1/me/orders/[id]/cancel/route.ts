import { cancelOrderSchema, idSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { cancelOrder } from "@/server/orders/cancel";

/** Only before the store accepts. */
export const POST = route(
  async (request, context: RouteContext<"/api/v1/me/orders/[id]/cancel">) => {
    const { userId } = await requireAuth(request, ["CUSTOMER"]);
    const id = idSchema.parse((await context.params).id);
    const { note } = await parseBody(request, cancelOrderSchema);
    return ok(await cancelOrder(userId, id, note));
  },
);
