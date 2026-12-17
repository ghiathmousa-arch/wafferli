import {
  checkPlacement,
  getOpenOrderLimit,
  isNewCustomer,
  OPEN_ORDER_STATUSES,
} from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import {
  idempotencyKeySchema,
  IDEMPOTENCY_KEY_HEADER,
  type createOrderSchema,
  type OrderAddressSnapshot,
  type OrderView,
} from "@wafferli/shared";
import type { NextRequest } from "next/server";
import type { z } from "zod";
import { foundOrThrow } from "@/server/auth/ownership";
import { isUniqueViolation } from "@/server/db-errors";
import { ApiError } from "@/server/http/api-error";
import { getRateLimiter, RATE_LIMITS, tooManyRequests } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";
import { chosenOptions, loadCart, requireArea, type Destination } from "./cart";
import { getCustomerOrder } from "./view";

type CreateOrderInput = z.output<typeof createOrderSchema>;
type Tx = Prisma.TransactionClient;

/** The header is a UUID made by the app once per "اطلب" press, and sent again on retry. */
export function readIdempotencyKey(request: NextRequest): string {
  const parsed = idempotencyKeySchema.safeParse(request.headers.get(IDEMPOTENCY_KEY_HEADER));
  if (!parsed.success) throw new ApiError("IDEMPOTENCY_KEY_REQUIRED");
  return parsed.data;
}

async function existingOrder(
  db: Tx | ReturnType<typeof getPrisma>,
  customerId: string,
  key: string,
) {
  return db.order.findUnique({
    where: { customerId_idempotencyKey: { customerId, idempotencyKey: key } },
    select: { id: true },
  });
}

/** Where the order goes, copied into the order so later edits never change it. */
async function resolveDestination(
  tx: Tx,
  customer: { id: string; phone: string },
  input: CreateOrderInput,
): Promise<{ destination: Destination; snapshot: Prisma.InputJsonValue }> {
  if (input.fulfillment === "PICKUP") {
    return {
      destination: { area: null },
      snapshot: { contactPhone: input.contactPhone ?? customer.phone },
    };
  }
  if (input.addressId !== undefined) {
    const saved = foundOrThrow(
      await tx.address.findFirst({
        where: { id: input.addressId, userId: customer.id },
        select: {
          label: true,
          details: true,
          landmark: true,
          contactPhone: true,
          area: { select: { id: true, name: true, active: true } },
        },
      }),
    );
    const { id, name, active } = saved.area;
    if (!active) throw new ApiError("AREA_NOT_COVERED");
    const snapshot: OrderAddressSnapshot = {
      label: saved.label,
      area: { id, name },
      details: saved.details,
      landmark: saved.landmark,
      contactPhone: input.contactPhone ?? saved.contactPhone ?? customer.phone,
    };
    return { destination: { area: { id, name } }, snapshot: { ...snapshot } };
  }
  const typed = input.address;
  if (!typed) throw new ApiError("ADDRESS_REQUIRED");
  const area = await requireArea(tx, typed.areaId, "address.areaId");
  const snapshot: OrderAddressSnapshot = {
    label: null,
    area,
    details: typed.details,
    landmark: typed.landmark,
    contactPhone: input.contactPhone ?? customer.phone,
  };
  return { destination: { area }, snapshot: { ...snapshot } };
}

/**
 * "زبون جديد" for the store: no confirmed order yet, or the last outcome was
 * NOT_RECEIVED. It also decides the open-order limit.
 */
async function customerIsNew(tx: Tx, customerId: string): Promise<boolean> {
  const outcomes = await tx.orderEvent.findMany({
    where: { order: { customerId }, toStatus: { in: ["CONFIRMED", "NOT_RECEIVED"] } },
    select: { toStatus: true, createdAt: true },
  });
  return isNewCustomer(
    outcomes.map((event) => ({
      status: event.toStatus as "CONFIRMED" | "NOT_RECEIVED",
      at: event.createdAt,
    })),
  );
}

/**
 * Places an order. The same Idempotency-Key gives back the same order, however
 * often the app retries. Everything is checked again here: the app's total is
 * only compared, never used.
 */
export async function createOrder(
  customerId: string,
  idempotencyKey: string,
  input: CreateOrderInput,
): Promise<{ order: OrderView; created: boolean }> {
  const prisma = getPrisma();
  const replay = await existingOrder(prisma, customerId, idempotencyKey);
  if (replay) return { order: await getCustomerOrder(customerId, replay.id), created: false };

  // Only orders that go through count towards the hourly limit, not refused attempts.
  const limiter = getRateLimiter();
  const allowance = await limiter.peek(RATE_LIMITS.createOrder, customerId);
  if (!allowance.allowed) throw tooManyRequests(allowance.retryAfterSeconds);

  const now = new Date();
  let placed: { id: string; created: boolean };
  try {
    placed = await prisma.$transaction(
      async (tx) => {
        // One customer places one order at a time: limits and rewards stay exact.
        const [customer] = await tx.$queryRaw<{ id: string; phone: string }[]>`
          SELECT "id", "phone" FROM "User" WHERE "id" = ${customerId} FOR UPDATE`;
        if (!customer) throw new ApiError("UNAUTHENTICATED");
        const again = await existingOrder(tx, customerId, idempotencyKey);
        if (again) return { id: again.id, created: false };

        const { destination, snapshot } = await resolveDestination(tx, customer, input);
        const cart = await loadCart(tx, customerId, input, destination, now);
        const problem = cart.quote.problems[0];
        if (problem) {
          throw new ApiError(
            problem.code,
            problem.itemIndex === undefined ? undefined : { itemIndex: problem.itemIndex },
          );
        }

        const [isNew, limits, openOrders] = await Promise.all([
          customerIsNew(tx, customerId),
          getSetting("openOrderLimits"),
          tx.order.count({ where: { customerId, status: { in: [...OPEN_ORDER_STATUSES] } } }),
        ]);
        const { invoice, appliedReward } = cart.quote;
        const placement = checkPlacement({
          customerBanned: false, // requireAuth already refused banned accounts
          storeAcceptingOrders: cart.store.open.isOpen,
          openOrderCount: openOrders,
          openOrderLimit: getOpenOrderLimit(isNew, limits),
          subtotal: invoice.subtotal,
          minOrder: cart.store.delivery.minOrder,
          total: invoice.total,
          expectedTotal: input.expectedTotal,
        });
        if (!placement.ok) {
          throw new ApiError(
            placement.code,
            placement.code === "TOTAL_CHANGED"
              ? { total: invoice.total }
              : placement.code === "TOO_MANY_OPEN_ORDERS"
                ? { limit: getOpenOrderLimit(isNew, limits) }
                : undefined,
          );
        }

        const order = await tx.order.create({
          data: {
            customerId,
            brandId: cart.store.id,
            branchId: cart.branch.id,
            status: "NEW",
            fulfillment: input.fulfillment,
            addressSnapshot: snapshot,
            notes: input.notes || null,
            subtotal: invoice.subtotal,
            loyaltyDiscount: invoice.loyaltyDiscount,
            loyaltyRewardType: appliedReward?.type ?? null,
            deliveryFee: invoice.deliveryFee,
            total: invoice.total,
            isFirstOrder: isNew,
            idempotencyKey,
            items: {
              create: cart.quote.lineItemIndexes.map((index, line) => {
                const offer = cart.offers[index];
                const item = input.items[index];
                const priced = invoice.lines[line];
                if (!offer || !item || !priced) throw new Error("Quote and cart disagree");
                return {
                  offerId: offer.id,
                  titleSnapshot: offer.title,
                  unitPriceSnapshot: priced.unitPrice,
                  quantity: priced.quantity,
                  lineTotal: priced.lineTotal,
                  options: {
                    create: chosenOptions(offer, item.optionValueIds).map((option) => ({
                      groupNameSnapshot: option.group,
                      valueNameSnapshot: option.value,
                      extraPriceSnapshot: option.extraPrice,
                    })),
                  },
                };
              }),
            },
            events: {
              create: { toStatus: "NEW", actorId: customerId, actorType: "CUSTOMER" },
            },
          },
          select: { id: true },
        });
        await tx.analyticsEvent.createMany({
          data: input.items.map((item) => ({
            type: "ORDER" as const,
            offerId: item.offerId,
            brandId: cart.store.id,
            userId: customerId,
          })),
        });
        return { id: order.id, created: true };
      },
      { timeout: 15_000 },
    );
  } catch (error) {
    // The same key at the same moment from two connections: the first one won.
    if (isUniqueViolation(error)) {
      const winner = await existingOrder(prisma, customerId, idempotencyKey);
      if (winner) return { order: await getCustomerOrder(customerId, winner.id), created: false };
    }
    throw error;
  }

  if (placed.created) await limiter.hit(RATE_LIMITS.createOrder, customerId);
  return { order: await getCustomerOrder(customerId, placed.id), created: placed.created };
}
