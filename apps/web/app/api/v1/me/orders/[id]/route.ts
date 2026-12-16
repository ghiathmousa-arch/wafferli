import { getPrisma } from "@wafferli/db";
import { requireAuth } from "@/server/auth/guards";
import { foundOrThrow, ownedByCustomer } from "@/server/auth/ownership";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";

export const GET = route(async (request, context: RouteContext<"/api/v1/me/orders/[id]">) => {
  const auth = await requireAuth(request, ["CUSTOMER"]);
  const { id } = await context.params;
  const order = await getPrisma().order.findFirst({
    where: { id, ...ownedByCustomer(auth) },
    select: {
      id: true,
      number: true,
      status: true,
      fulfillment: true,
      addressSnapshot: true,
      notes: true,
      subtotal: true,
      loyaltyDiscount: true,
      deliveryFee: true,
      total: true,
      currency: true,
      createdAt: true,
      brand: { select: { id: true, name: true, logoUrl: true } },
      items: {
        select: {
          id: true,
          offerId: true,
          titleSnapshot: true,
          unitPriceSnapshot: true,
          quantity: true,
          lineTotal: true,
          options: {
            select: {
              groupNameSnapshot: true,
              valueNameSnapshot: true,
              extraPriceSnapshot: true,
            },
          },
        },
      },
    },
  });
  return ok(foundOrThrow(order));
});
