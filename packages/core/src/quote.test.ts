import { describe, expect, it } from "vitest";
import type { CartOffer } from "./cart";
import { quoteOrder, type QuoteItem } from "./quote";

const now = new Date("2026-12-18T12:00:00Z");
const offer = (overrides: Partial<CartOffer & { priceAfter: number }> = {}) => ({
  brandId: "s1",
  startsAt: new Date("2026-12-01T00:00:00Z"),
  endsAt: null,
  soldOut: false,
  hidden: false,
  reviewStatus: "APPROVED" as const,
  deletedAt: null,
  priceAfter: 400,
  ...overrides,
});
const size = { id: "size", required: true, minSelect: 1, maxSelect: 1, valueIds: ["s", "d"] };
const extras = { id: "extra", required: false, minSelect: 0, maxSelect: 3, valueIds: ["c", "f"] };
const burger = (selected: string[], quantity = 1, overrides = {}): QuoteItem => ({
  offer: offer(overrides),
  optionGroups: [size, extras],
  selectedValueIds: selected,
  extraPrices: { s: 0, d: 120, c: 40, f: 60 },
  quantity,
});
const drink = (quantity = 1): QuoteItem => ({
  offer: offer({ priceAfter: 75 }),
  optionGroups: [],
  selectedValueIds: [],
  extraPrices: {},
  quantity,
});
const zones = {
  deliveryMode: "ZONES" as const,
  flatDeliveryFee: 0,
  deliveryPaused: false,
  zones: [
    { areaId: "kafarsouseh", fee: 30 },
    { areaId: "free", fee: 0 },
  ],
  minOrder: 200,
};
const base = {
  storeId: "s1",
  storeAcceptingOrders: true,
  branch: zones,
  destination: { fulfillment: "DELIVERY" as const, areaId: "kafarsouseh" },
  reward: null,
  now,
};

describe("quoteOrder", () => {
  it("prices options, the loyalty discount and the zone fee", () => {
    const result = quoteOrder({
      ...base,
      items: [burger(["s", "f", "c"]), drink()],
      reward: { type: "PERCENT", percent: 20, maxDiscount: 150 },
    });
    expect(result.problems).toEqual([]);
    expect(result.invoice).toMatchObject({
      subtotal: 575,
      loyaltyDiscount: 115,
      deliveryFee: 30,
      total: 490,
    });
    expect(result.invoice.lines.map((line) => line.unitPrice)).toEqual([500, 75]);
  });

  it("reports every problem, with the cart index, and still prices the rest", () => {
    const result = quoteOrder({
      ...base,
      storeAcceptingOrders: false,
      items: [
        burger(["s"], 1, { soldOut: true }),
        { ...drink(), offer: null },
        burger([]),
        burger(["s"], 1, { brandId: "other" }),
      ],
    });
    expect(result.problems).toEqual([
      { code: "OFFER_SOLD_OUT", itemIndex: 0 },
      { code: "OFFER_UNAVAILABLE", itemIndex: 1 },
      { code: "OPTION_TOO_FEW", itemIndex: 2 },
      { code: "CART_MIXED_STORES", itemIndex: 3 },
      { code: "STORE_CLOSED" },
    ]);
    expect(result.lineItemIndexes).toEqual([0, 2]);
    expect(result.invoice.subtotal).toBe(800);
  });

  it("says when an offer has ended since it was put in the cart", () => {
    const result = quoteOrder({ ...base, items: [burger(["s"], 1, { endsAt: now })] });
    expect(result.problems).toEqual([{ code: "OFFER_EXPIRED", itemIndex: 0 }]);
  });

  it("checks the minimum on the subtotal", () => {
    expect(quoteOrder({ ...base, items: [drink(2)] }).problems).toEqual([
      { code: "BELOW_MIN_ORDER" },
    ]);
    expect(quoteOrder({ ...base, items: [drink(3)] }).problems).toEqual([]);
  });

  it("needs an area for delivery, and the store has to cover it", () => {
    const items = [burger(["s"])];
    expect(
      quoteOrder({ ...base, items, destination: { fulfillment: "DELIVERY", areaId: null } })
        .problems,
    ).toEqual([{ code: "ADDRESS_REQUIRED" }]);
    expect(
      quoteOrder({ ...base, items, destination: { fulfillment: "DELIVERY", areaId: "mazzeh" } })
        .problems,
    ).toEqual([{ code: "AREA_NOT_COVERED" }]);
    const pickupOnly = { ...zones, deliveryMode: "PICKUP_ONLY" as const };
    expect(quoteOrder({ ...base, items, branch: pickupOnly }).problems).toEqual([
      { code: "DELIVERY_NOT_AVAILABLE" },
    ]);
    const pickup = quoteOrder({ ...base, items, destination: { fulfillment: "PICKUP" } });
    expect(pickup.problems).toEqual([]);
    expect(pickup.invoice.deliveryFee).toBe(0);
  });

  it("keeps a free-delivery reward when there is no fee to save", () => {
    const reward = { type: "FREE_DELIVERY" as const };
    const items = [burger(["s"])];
    const delivered = quoteOrder({ ...base, items, reward });
    expect(delivered.appliedReward).toEqual(reward);
    expect(delivered.invoice.deliveryFee).toBe(0);

    const pickup = quoteOrder({ ...base, items, reward, destination: { fulfillment: "PICKUP" } });
    expect(pickup.appliedReward).toBeNull();
    const freeZone = quoteOrder({
      ...base,
      items,
      reward,
      destination: { fulfillment: "DELIVERY", areaId: "free" },
    });
    expect(freeZone.appliedReward).toBeNull();
  });

  it("says the cart is empty", () => {
    expect(quoteOrder({ ...base, items: [] }).problems).toContainEqual({ code: "CART_EMPTY" });
  });
});
