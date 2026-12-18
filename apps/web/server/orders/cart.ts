import {
  getNextOrderReward,
  toLoyaltyProgram,
  quoteOrder,
  type LoyaltyOrder,
  type QuoteItem,
  type QuoteResult,
} from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import {
  ERRORS,
  IMAGE_WIDTHS,
  sizedImageUrl,
  type OrderQuote,
  type QuoteLine,
} from "@wafferli/shared";
import { foundOrThrow } from "@/server/auth/ownership";
import { loadStoreContexts, toOpenView, type StoreContext } from "@/server/catalog/store-context";
import { loadLoyaltyOrders, toLoyaltyView } from "@/server/customer/loyalty";
import { invalidField } from "@/server/http/api-error";

type Db = Prisma.TransactionClient | ReturnType<typeof getPrisma>;

export interface CartInput {
  storeId: string;
  items: { offerId: string; quantity: number; optionValueIds: string[] }[];
  fulfillment: "DELIVERY" | "PICKUP";
}

/** Where a delivery goes, once the address is known. */
export interface Destination {
  area: { id: string; name: string } | null;
}

const offerSelect = {
  id: true,
  brandId: true,
  title: true,
  imageUrl: true,
  priceAfter: true,
  startsAt: true,
  endsAt: true,
  soldOut: true,
  hidden: true,
  reviewStatus: true,
  deletedAt: true,
  optionGroups: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: {
      group: {
        select: {
          id: true,
          name: true,
          required: true,
          minSelect: true,
          maxSelect: true,
          values: { select: { id: true, name: true, extraPrice: true } },
        },
      },
    },
  },
} satisfies Prisma.OfferSelect;

type OfferRow = Prisma.OfferGetPayload<{ select: typeof offerSelect }>;

/** Everything a quote is made of, read inside the caller's transaction when there is one. */
export interface LoadedCart {
  store: StoreContext;
  branch: { id: string };
  offers: (OfferRow | null)[];
  quote: QuoteResult;
  loyaltyOrders: LoyaltyOrder[];
  program: Prisma.LoyaltyProgramGetPayload<object> | null;
  destination: Destination;
}

/** An active area, or a validation error on `field`. */
export async function requireArea(db: Db, areaId: string, field: string) {
  const area = await db.area.findFirst({
    where: { id: areaId, active: true },
    select: { id: true, name: true },
  });
  if (!area) throw invalidField(field, "اختار منطقة من القائمة");
  return area;
}

/**
 * Reads the store, the offers and the customer's loyalty, and runs quoteOrder
 * from core on them. Nothing sent by the app is trusted but ids and counts.
 * A store that customers cannot see answers NOT_FOUND.
 */
export async function loadCart(
  db: Db,
  customerId: string,
  input: CartInput,
  destination: Destination,
  now: Date,
): Promise<LoadedCart> {
  const store = foundOrThrow(
    (await loadStoreContexts([input.storeId], now)).get(input.storeId) ?? null,
  );
  const [branch, rows, program, loyaltyOrders] = await Promise.all([
    db.branch.findUniqueOrThrow({
      where: { id: store.branch.id },
      select: {
        id: true,
        deliveryMode: true,
        flatDeliveryFee: true,
        deliveryPaused: true,
        minOrder: true,
        zones: { select: { areaId: true, fee: true } },
      },
    }),
    db.offer.findMany({
      where: { id: { in: [...new Set(input.items.map((item) => item.offerId))] } },
      select: offerSelect,
    }),
    db.loyaltyProgram.findUnique({ where: { brandId: store.id } }),
    loadLoyaltyOrders(customerId, store.id, db),
  ]);

  const byId = new Map(rows.map((row) => [row.id, row]));
  const offers = input.items.map((item) => byId.get(item.offerId) ?? null);
  const items: QuoteItem[] = input.items.map((item, index) => {
    const offer = offers[index] ?? null;
    const groups = offer?.optionGroups.map(({ group }) => group) ?? [];
    return {
      offer,
      optionGroups: groups.map((group) => ({
        id: group.id,
        required: group.required,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        valueIds: group.values.map((value) => value.id),
      })),
      selectedValueIds: item.optionValueIds,
      extraPrices: Object.fromEntries(
        groups.flatMap((group) => group.values.map((value) => [value.id, value.extraPrice])),
      ),
      quantity: item.quantity,
    };
  });

  const quote = quoteOrder({
    storeId: store.id,
    items,
    storeAcceptingOrders: store.open.isOpen,
    branch,
    destination:
      input.fulfillment === "PICKUP"
        ? { fulfillment: "PICKUP" }
        : { fulfillment: "DELIVERY", areaId: destination.area?.id ?? null },
    reward: getNextOrderReward(toLoyaltyProgram(program), loyaltyOrders),
    now,
  });
  return { store, branch, offers, quote, loyaltyOrders, program, destination };
}

/** The chosen options of one cart item, by name, for the invoice and the snapshot. */
export function chosenOptions(offer: OfferRow, valueIds: readonly string[]) {
  const chosen = new Set(valueIds);
  return offer.optionGroups.flatMap(({ group }) =>
    group.values
      .filter((value) => chosen.has(value.id))
      .map((value) => ({ group: group.name, value: value.name, extraPrice: value.extraPrice })),
  );
}

export function toOrderQuote(cart: LoadedCart, input: CartInput): OrderQuote {
  const { store, quote, offers, program, loyaltyOrders, destination } = cart;
  const lines: QuoteLine[] = quote.lineItemIndexes.flatMap((index, line) => {
    const offer = offers[index];
    const item = input.items[index];
    const priced = quote.invoice.lines[line];
    if (!offer || !item || !priced) return [];
    return [
      {
        index,
        offerId: offer.id,
        title: offer.title,
        imageUrl: sizedImageUrl(offer.imageUrl, IMAGE_WIDTHS.card),
        unitPrice: priced.unitPrice,
        quantity: priced.quantity,
        lineTotal: priced.lineTotal,
        options: chosenOptions(offer, item.optionValueIds),
      },
    ];
  });
  const loyalty = toLoyaltyView(program, loyaltyOrders);
  const reward = quote.appliedReward;
  const { subtotal, loyaltyDiscount, deliveryFee, total } = quote.invoice;
  return {
    store: {
      id: store.id,
      name: store.name,
      logoUrl: sizedImageUrl(store.logoUrl, IMAGE_WIDTHS.logo),
      areaName: store.branch.areaName,
      address: store.branch.address,
      open: toOpenView(store.open),
    },
    fulfillment: input.fulfillment,
    lines,
    subtotal,
    loyaltyDiscount,
    deliveryFee,
    total,
    loyaltyReward:
      reward && loyalty
        ? {
            type: reward.type,
            percent: reward.type === "PERCENT" ? reward.percent : null,
            maxDiscount: reward.type === "PERCENT" ? reward.maxDiscount : null,
            orderNumber: loyalty.nextOrderNumber,
          }
        : null,
    loyalty,
    delivery: store.delivery,
    area: destination.area,
    minOrder: store.delivery.minOrder,
    missingForMinOrder: Math.max(0, store.delivery.minOrder - subtotal),
    acceptedPayments: store.acceptedPayments,
    policyText: store.policyText,
    problems: quote.problems.map((problem) => ({
      ...problem,
      message: ERRORS[problem.code].message,
    })),
    canPlace: quote.problems.length === 0,
  };
}
