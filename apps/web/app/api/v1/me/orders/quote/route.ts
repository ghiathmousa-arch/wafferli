import { quoteOrderSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { getPrisma } from "@wafferli/db";
import { foundOrThrow } from "@/server/auth/ownership";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { loadCart, requireArea, toOrderQuote, type Destination } from "@/server/orders/cart";

/**
 * The invoice for the cart and checkout screens, computed by core from the
 * database. Problems come back in `problems` instead of as an error, so the
 * screen can show the invoice and what to fix at the same time.
 */
export const POST = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  const input = await parseBody(request, quoteOrderSchema);
  const prisma = getPrisma();
  let destination: Destination = { area: null };
  if (input.fulfillment === "DELIVERY" && input.addressId) {
    const address = foundOrThrow(
      await prisma.address.findFirst({
        where: { id: input.addressId, userId },
        select: { area: { select: { id: true, name: true } } },
      }),
    );
    destination = { area: address.area };
  } else if (input.fulfillment === "DELIVERY" && input.areaId) {
    destination = { area: await requireArea(prisma, input.areaId, "areaId") };
  }
  const cart = await loadCart(prisma, userId, input, destination, new Date());
  return ok(toOrderQuote(cart, input));
});
