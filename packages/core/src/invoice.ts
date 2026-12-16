import { assertInteger } from "./assert";

export interface InvoiceItem {
  priceAfter: number;
  /** extraPrice of every selected option value. */
  optionExtraPrices: readonly number[];
  quantity: number;
}

export type LoyaltyReward =
  | { type: "PERCENT"; percent: number; /** null = no cap */ maxDiscount: number | null }
  | { type: "FREE_DELIVERY" };

export interface InvoiceLine {
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Invoice {
  lines: InvoiceLine[];
  subtotal: number;
  loyaltyDiscount: number;
  deliveryFee: number;
  total: number;
}

/** All amounts are integers in new Syrian lira; percentages round down. */
export function calculateInvoice(input: {
  items: readonly InvoiceItem[];
  deliveryFee: number;
  reward?: LoyaltyReward | null;
}): Invoice {
  const { items, reward } = input;
  assertInteger(input.deliveryFee, "deliveryFee");

  const lines = items.map((item) => {
    assertInteger(item.priceAfter, "priceAfter");
    assertInteger(item.quantity, "quantity", 1);
    const unitPrice = item.optionExtraPrices.reduce((sum, extra) => {
      assertInteger(extra, "extraPrice");
      return sum + extra;
    }, item.priceAfter);
    return { unitPrice, quantity: item.quantity, lineTotal: unitPrice * item.quantity };
  });

  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  assertInteger(subtotal, "subtotal");

  let loyaltyDiscount = 0;
  let deliveryFee = input.deliveryFee;
  if (reward?.type === "PERCENT") {
    assertInteger(reward.percent, "percent");
    if (reward.percent > 100) throw new RangeError("percent must be <= 100");
    loyaltyDiscount = Math.floor((subtotal * reward.percent) / 100);
    if (reward.maxDiscount !== null) {
      assertInteger(reward.maxDiscount, "maxDiscount");
      loyaltyDiscount = Math.min(loyaltyDiscount, reward.maxDiscount);
    }
  } else if (reward?.type === "FREE_DELIVERY") {
    deliveryFee = 0;
  }

  return {
    lines,
    subtotal,
    loyaltyDiscount,
    deliveryFee,
    total: subtotal - loyaltyDiscount + deliveryFee,
  };
}

export interface BranchDelivery {
  deliveryMode: "ALL_DAMASCUS" | "ZONES" | "PICKUP_ONLY";
  flatDeliveryFee: number;
  deliveryPaused: boolean;
  zones: readonly { areaId: string; fee: number }[];
}

export type DeliveryFeeResult =
  | { ok: true; fee: number }
  | { ok: false; code: "DELIVERY_NOT_AVAILABLE" | "DELIVERY_PAUSED" | "AREA_NOT_COVERED" };

export function resolveDeliveryFee(
  branch: BranchDelivery,
  destination: { fulfillment: "PICKUP" } | { fulfillment: "DELIVERY"; areaId: string },
): DeliveryFeeResult {
  if (destination.fulfillment === "PICKUP") return { ok: true, fee: 0 };
  if (branch.deliveryMode === "PICKUP_ONLY") return { ok: false, code: "DELIVERY_NOT_AVAILABLE" };
  if (branch.deliveryPaused) return { ok: false, code: "DELIVERY_PAUSED" };
  if (branch.deliveryMode === "ALL_DAMASCUS") return { ok: true, fee: branch.flatDeliveryFee };

  const zone = branch.zones.find((z) => z.areaId === destination.areaId);
  return zone ? { ok: true, fee: zone.fee } : { ok: false, code: "AREA_NOT_COVERED" };
}
