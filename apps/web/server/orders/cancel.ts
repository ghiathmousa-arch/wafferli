import { checkTransition } from "@wafferli/core";
import { getPrisma } from "@wafferli/db";
import type { OrderView } from "@wafferli/shared";
import { foundOrThrow } from "@/server/auth/ownership";
import { ApiError } from "@/server/http/api-error";
import { getCustomerOrder } from "./view";

/**
 * NEW → CANCELLED_BY_CUSTOMER, only before the store accepts. The update is
 * conditional on the status still being NEW, so a store that accepts at the
 * same moment wins cleanly and the customer is told the status changed.
 * A loyalty reward used by this order becomes available again (see core).
 */
export async function cancelOrder(
  customerId: string,
  id: string,
  note: string | undefined,
): Promise<OrderView> {
  const prisma = getPrisma();
  const order = foundOrThrow(
    await prisma.order.findFirst({
      where: { id, customerId },
      select: { status: true, fulfillment: true },
    }),
  );
  const check = checkTransition({
    from: order.status,
    to: "CANCELLED_BY_CUSTOMER",
    actor: "CUSTOMER",
    fulfillment: order.fulfillment,
  });
  if (!check.ok) throw new ApiError(check.code, { status: order.status });

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id, customerId, status: order.status },
      data: { status: "CANCELLED_BY_CUSTOMER" },
    });
    if (count !== 1) throw new ApiError("ORDER_STATUS_CHANGED");
    await tx.orderEvent.create({
      data: {
        orderId: id,
        fromStatus: order.status,
        toStatus: "CANCELLED_BY_CUSTOMER",
        actorId: customerId,
        actorType: "CUSTOMER",
        reason: note || null,
        responsibility: check.responsibility,
      },
    });
  });
  return getCustomerOrder(customerId, id);
}
