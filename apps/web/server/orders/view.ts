import { isOpenOrder } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import {
  IMAGE_WIDTHS,
  sizedImageUrl,
  type OrderListItem,
  type OrderView,
  type PageQuery,
} from "@wafferli/shared";
import { foundOrThrow, ownedByCustomer } from "@/server/auth/ownership";
import { keysetPage } from "@/server/http/paging";

type Db = Prisma.TransactionClient | ReturnType<typeof getPrisma>;

const orderSelect = {
  id: true,
  number: true,
  status: true,
  fulfillment: true,
  addressSnapshot: true,
  notes: true,
  subtotal: true,
  loyaltyDiscount: true,
  loyaltyRewardType: true,
  deliveryFee: true,
  total: true,
  createdAt: true,
  brand: { select: { id: true, name: true, logoUrl: true } },
  branch: { select: { phone: true } },
  items: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      offerId: true,
      titleSnapshot: true,
      unitPriceSnapshot: true,
      quantity: true,
      lineTotal: true,
      options: {
        orderBy: { createdAt: "asc" },
        select: { groupNameSnapshot: true, valueNameSnapshot: true, extraPriceSnapshot: true },
      },
    },
  },
  events: {
    orderBy: { createdAt: "asc" },
    select: { toStatus: true, createdAt: true, reason: true },
  },
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

function toOrderView(order: OrderRow): OrderView {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    fulfillment: order.fulfillment,
    store: {
      id: order.brand.id,
      name: order.brand.name,
      logoUrl: sizedImageUrl(order.brand.logoUrl, IMAGE_WIDTHS.logo),
      phone: order.branch.phone,
    },
    // Written by createOrder only, in one of the two shapes of OrderView["address"].
    address: order.addressSnapshot as OrderView["address"],
    notes: order.notes,
    items: order.items.map((item) => ({
      id: item.id,
      offerId: item.offerId,
      title: item.titleSnapshot,
      unitPrice: item.unitPriceSnapshot,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
      options: item.options.map((option) => ({
        group: option.groupNameSnapshot,
        value: option.valueNameSnapshot,
        extraPrice: option.extraPriceSnapshot,
      })),
    })),
    subtotal: order.subtotal,
    loyaltyDiscount: order.loyaltyDiscount,
    loyaltyRewardType: order.loyaltyRewardType,
    deliveryFee: order.deliveryFee,
    total: order.total,
    createdAt: order.createdAt.toISOString(),
    canCancel: order.status === "NEW",
    events: order.events.map((event) => ({
      status: event.toStatus,
      at: event.createdAt.toISOString(),
      reason: event.reason,
    })),
  };
}

/** One of the customer's own orders; anybody else's answers NOT_FOUND. */
export async function getCustomerOrder(
  customerId: string,
  id: string,
  db: Db = getPrisma(),
): Promise<OrderView> {
  const order = await db.order.findFirst({
    where: { id, ...ownedByCustomer({ userId: customerId }) },
    select: orderSelect,
  });
  return toOrderView(foundOrThrow(order));
}

/** Waiting for "وصلك طلبك؟" still belongs with the current orders. */
const CURRENT = ["NEW", "ACCEPTED", "READY", "OUT_FOR_DELIVERY", "HANDED_OVER"] as const;

/** "طلباتي", newest first, one tab at a time. */
export async function listCustomerOrders(
  customerId: string,
  query: PageQuery & { tab: "current" | "past" },
): Promise<{ items: OrderListItem[]; nextCursor: string | null; total: number }> {
  const prisma = getPrisma();
  const status = query.tab === "current" ? { in: [...CURRENT] } : { notIn: [...CURRENT] };
  const where = { customerId, status };
  const page = keysetPage("createdAt", "desc", query);
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where: { AND: [where, page.where] },
      ...page.args,
      select: {
        id: true,
        number: true,
        status: true,
        fulfillment: true,
        total: true,
        createdAt: true,
        brand: { select: { id: true, name: true, logoUrl: true } },
        items: {
          orderBy: { createdAt: "asc" },
          select: { titleSnapshot: true, quantity: true },
        },
        events: {
          where: { reason: { not: null } },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { reason: true },
        },
        complaints: { take: 1, select: { id: true } },
      },
    }),
    prisma.order.count({ where }),
  ]);
  const { items, meta } = page.split(rows);
  return {
    items: items.map((order) => ({
      id: order.id,
      number: order.number,
      status: order.status,
      fulfillment: order.fulfillment,
      store: {
        id: order.brand.id,
        name: order.brand.name,
        logoUrl: sizedImageUrl(order.brand.logoUrl, IMAGE_WIDTHS.logo),
      },
      items: order.items.map((item) => ({ title: item.titleSnapshot, quantity: item.quantity })),
      total: order.total,
      createdAt: order.createdAt.toISOString(),
      reason: isOpenOrder(order.status) ? null : (order.events[0]?.reason ?? null),
      hasComplaint: order.complaints.length > 0,
    })),
    nextCursor: meta.nextCursor,
    total,
  };
}
