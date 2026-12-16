import { describe, expect, it } from "vitest";
import { checkPlacement } from "./placement";

const valid = {
  customerBanned: false,
  storeAcceptingOrders: true,
  openOrderCount: 0,
  openOrderLimit: 1,
  subtotal: 100,
  minOrder: 100,
  total: 120,
  expectedTotal: 120,
};

describe("checkPlacement", () => {
  it("accepts an order exactly at the minimum", () => {
    expect(checkPlacement(valid)).toEqual({ ok: true });
  });

  it.each([
    [{ customerBanned: true }, "CUSTOMER_BANNED"],
    [{ storeAcceptingOrders: false }, "STORE_CLOSED"],
    [{ openOrderCount: 1 }, "TOO_MANY_OPEN_ORDERS"],
    [{ subtotal: 99 }, "BELOW_MIN_ORDER"],
    [{ expectedTotal: 119 }, "TOTAL_CHANGED"],
    [{ expectedTotal: 121 }, "TOTAL_CHANGED"],
  ])("%j -> %s", (overrides, code) => {
    expect(checkPlacement({ ...valid, ...overrides })).toEqual({ ok: false, code });
  });
});
