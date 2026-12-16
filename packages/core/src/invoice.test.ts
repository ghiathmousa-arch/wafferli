import { describe, expect, it } from "vitest";
import { type BranchDelivery, calculateInvoice, resolveDeliveryFee } from "./invoice";

const item = (priceAfter: number, quantity = 1, optionExtraPrices: number[] = []) => ({
  priceAfter,
  quantity,
  optionExtraPrices,
});

describe("calculateInvoice", () => {
  it("adds options to the unit price before multiplying", () => {
    expect(
      calculateInvoice({ items: [item(100, 2, [10, 5]), item(50, 3)], deliveryFee: 20 }),
    ).toEqual({
      lines: [
        { unitPrice: 115, quantity: 2, lineTotal: 230 },
        { unitPrice: 50, quantity: 3, lineTotal: 150 },
      ],
      subtotal: 380,
      loyaltyDiscount: 0,
      deliveryFee: 20,
      total: 400,
    });
  });

  it("takes the percentage from the subtotal only, rounded down", () => {
    const invoice = calculateInvoice({
      items: [item(99)],
      deliveryFee: 50,
      reward: { type: "PERCENT", percent: 15, maxDiscount: null },
    });
    expect(invoice.loyaltyDiscount).toBe(14); // 14.85
    expect(invoice.total).toBe(99 - 14 + 50);
  });

  it.each([
    [99, 99],
    [100, 100],
    [101, 100],
  ])("caps a discount of 100 at maxDiscount %i -> %i", (maxDiscount, expected) => {
    const invoice = calculateInvoice({
      items: [item(1000)],
      deliveryFee: 0,
      reward: { type: "PERCENT", percent: 10, maxDiscount },
    });
    expect(invoice.loyaltyDiscount).toBe(expected);
  });

  it("never goes below the delivery fee, even at 100%", () => {
    const invoice = calculateInvoice({
      items: [item(333)],
      deliveryFee: 25,
      reward: { type: "PERCENT", percent: 100, maxDiscount: null },
    });
    expect(invoice.total).toBe(25);
  });

  it("zeroes the delivery fee for a free delivery reward", () => {
    expect(
      calculateInvoice({
        items: [item(200)],
        deliveryFee: 30,
        reward: { type: "FREE_DELIVERY" },
      }),
    ).toMatchObject({ subtotal: 200, loyaltyDiscount: 0, deliveryFee: 0, total: 200 });
  });

  it.each([
    ["fractional price", [item(10.5)], 0],
    ["negative price", [item(-1)], 0],
    ["zero quantity", [item(10, 0)], 0],
    ["fractional quantity", [item(10, 1.5)], 0],
    ["negative option price", [item(10, 1, [-5])], 0],
    ["NaN delivery fee", [item(10)], Number.NaN],
    ["unsafe subtotal", [item(Number.MAX_SAFE_INTEGER, 2)], 0],
  ])("rejects %s", (_name, items, deliveryFee) => {
    expect(() => calculateInvoice({ items, deliveryFee })).toThrow(RangeError);
  });

  it("rejects a percentage above 100", () => {
    expect(() =>
      calculateInvoice({
        items: [item(10)],
        deliveryFee: 0,
        reward: { type: "PERCENT", percent: 101, maxDiscount: null },
      }),
    ).toThrow(RangeError);
  });
});

describe("resolveDeliveryFee", () => {
  const branch: BranchDelivery = {
    deliveryMode: "ZONES",
    flatDeliveryFee: 40,
    deliveryPaused: false,
    zones: [
      { areaId: "mazzeh", fee: 15 },
      { areaId: "midan", fee: 0 },
    ],
  };
  const to = (areaId: string) => ({ fulfillment: "DELIVERY", areaId }) as const;

  it("uses the zone fee, including a free zone", () => {
    expect(resolveDeliveryFee(branch, to("mazzeh"))).toEqual({ ok: true, fee: 15 });
    expect(resolveDeliveryFee(branch, to("midan"))).toEqual({ ok: true, fee: 0 });
  });

  it("refuses an area without a zone", () => {
    expect(resolveDeliveryFee(branch, to("qudsaya"))).toEqual({
      ok: false,
      code: "AREA_NOT_COVERED",
    });
  });

  it("uses the flat fee for all of Damascus", () => {
    expect(resolveDeliveryFee({ ...branch, deliveryMode: "ALL_DAMASCUS" }, to("any"))).toEqual({
      ok: true,
      fee: 40,
    });
  });

  it("refuses delivery when paused or pickup only", () => {
    expect(resolveDeliveryFee({ ...branch, deliveryPaused: true }, to("mazzeh"))).toEqual({
      ok: false,
      code: "DELIVERY_PAUSED",
    });
    expect(resolveDeliveryFee({ ...branch, deliveryMode: "PICKUP_ONLY" }, to("mazzeh"))).toEqual({
      ok: false,
      code: "DELIVERY_NOT_AVAILABLE",
    });
  });

  it("is always free and available for pickup", () => {
    for (const deliveryMode of ["ALL_DAMASCUS", "ZONES", "PICKUP_ONLY"] as const) {
      expect(
        resolveDeliveryFee(
          { ...branch, deliveryMode, deliveryPaused: true },
          { fulfillment: "PICKUP" },
        ),
      ).toEqual({ ok: true, fee: 0 });
    }
  });
});
