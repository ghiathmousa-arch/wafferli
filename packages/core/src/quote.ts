import {
  checkOffer,
  checkOptions,
  type CartOffer,
  type CartOptionGroup,
  type CartProblem,
} from "./cart";
import {
  calculateInvoice,
  resolveDeliveryFee,
  type BranchDelivery,
  type Invoice,
  type LoyaltyReward,
} from "./invoice";

export interface QuoteItem {
  /** null when the offer does not exist or belongs to another store. */
  offer: (CartOffer & { priceAfter: number }) | null;
  optionGroups: readonly CartOptionGroup[];
  selectedValueIds: readonly string[];
  /** extraPrice of every value of the offer's groups, by value id. */
  extraPrices: Readonly<Record<string, number>>;
  quantity: number;
}

export type QuoteProblemCode =
  | CartProblem
  | "STORE_CLOSED"
  | "BELOW_MIN_ORDER"
  | "ADDRESS_REQUIRED"
  | "DELIVERY_NOT_AVAILABLE"
  | "DELIVERY_PAUSED"
  | "AREA_NOT_COVERED";

export interface QuoteProblem {
  code: QuoteProblemCode;
  itemIndex?: number;
}

export interface QuoteResult {
  /** Lines only for items whose offer exists, in cart order. */
  invoice: Invoice;
  /** Index in the cart of each invoice line. */
  lineItemIndexes: number[];
  /** The reward this order uses, or null. */
  appliedReward: LoyaltyReward | null;
  problems: QuoteProblem[];
}

/**
 * The invoice for a cart of one store, and everything that stops it from being
 * ordered now. The server runs it again when the order is placed; the app may
 * run it only to show a total. Problems do not stop the calculation, so the
 * screen can show the invoice and every problem at once.
 *
 * A free-delivery reward is kept for a later order when this one pays no
 * delivery fee (pickup, or a free zone): using it would give nothing.
 */
export function quoteOrder(input: {
  storeId: string;
  items: readonly QuoteItem[];
  storeAcceptingOrders: boolean;
  branch: BranchDelivery & { minOrder: number };
  destination: { fulfillment: "PICKUP" } | { fulfillment: "DELIVERY"; areaId: string | null };
  reward: LoyaltyReward | null;
  now: Date;
}): QuoteResult {
  const problems: QuoteProblem[] = [];
  if (input.items.length === 0) problems.push({ code: "CART_EMPTY" });

  const priced: { itemIndex: number; item: QuoteItem; priceAfter: number }[] = [];
  input.items.forEach((item, itemIndex) => {
    if (item.offer === null) {
      problems.push({ code: "OFFER_UNAVAILABLE", itemIndex });
      return;
    }
    if (item.offer.brandId !== input.storeId) {
      problems.push({ code: "CART_MIXED_STORES", itemIndex });
      return;
    }
    const code =
      checkOffer(item.offer, input.now) ?? checkOptions(item.optionGroups, item.selectedValueIds);
    if (code) problems.push({ code, itemIndex });
    priced.push({ itemIndex, item, priceAfter: item.offer.priceAfter });
  });

  if (!input.storeAcceptingOrders) problems.push({ code: "STORE_CLOSED" });

  let deliveryFee = 0;
  const { destination } = input;
  if (destination.fulfillment === "DELIVERY") {
    if (destination.areaId === null) {
      problems.push({ code: "ADDRESS_REQUIRED" });
    } else {
      const fee = resolveDeliveryFee(input.branch, {
        fulfillment: "DELIVERY",
        areaId: destination.areaId,
      });
      if (fee.ok) deliveryFee = fee.fee;
      else problems.push({ code: fee.code });
    }
  }

  const appliedReward =
    input.reward?.type === "FREE_DELIVERY" && deliveryFee === 0 ? null : input.reward;

  const invoice = calculateInvoice({
    items: priced.map(({ item, priceAfter }) => ({
      priceAfter,
      // Unknown ids are already a problem above; they add nothing to the price.
      optionExtraPrices: item.selectedValueIds.flatMap((id) => {
        const extra = item.extraPrices[id];
        return extra === undefined ? [] : [extra];
      }),
      quantity: item.quantity,
    })),
    deliveryFee,
    reward: appliedReward,
  });

  if (invoice.subtotal < input.branch.minOrder) problems.push({ code: "BELOW_MIN_ORDER" });

  return {
    invoice,
    lineItemIndexes: priced.map(({ itemIndex }) => itemIndex),
    appliedReward,
    problems,
  };
}
