import { createOrderSchema, myOrdersQuerySchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, parseQuery, route } from "@/server/http/route";
import { createOrder, readIdempotencyKey } from "@/server/orders/create";
import { listCustomerOrders } from "@/server/orders/view";

/** "طلباتي": `tab=current` or `tab=past`, newest first. `meta.total` counts the tab. */
export const GET = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  const query = parseQuery(request, myOrdersQuerySchema);
  const { items, nextCursor, total } = await listCustomerOrders(userId, query);
  return ok(items, { meta: { nextCursor, total } });
});

/**
 * Places the order. Needs an Idempotency-Key header: sending the same key again
 * answers 200 with the order that was already made, instead of a second one.
 */
export const POST = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  const key = readIdempotencyKey(request);
  const input = await parseBody(request, createOrderSchema);
  const { order, created } = await createOrder(userId, key, input);
  return ok(order, { status: created ? 201 : 200 });
});
