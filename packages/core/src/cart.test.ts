import { describe, expect, it } from "vitest";
import { type CartOffer, checkCart, checkOffer, checkOptions } from "./cart";

const now = new Date("2026-12-16T12:00:00Z");
const offer = (overrides: Partial<CartOffer> = {}): CartOffer => ({
  brandId: "a",
  startsAt: new Date("2026-12-01T00:00:00Z"),
  endsAt: new Date("2026-12-31T00:00:00Z"),
  soldOut: false,
  hidden: false,
  reviewStatus: "APPROVED",
  deletedAt: null,
  ...overrides,
});

describe("checkOffer", () => {
  it.each([
    ["active", {}, null],
    ["without an end date", { endsAt: null }, null],
    ["starting now", { startsAt: now }, null],
    ["ending now", { endsAt: now }, "OFFER_EXPIRED"],
    ["not started", { startsAt: new Date(now.getTime() + 1) }, "OFFER_UNAVAILABLE"],
    ["sold out", { soldOut: true }, "OFFER_SOLD_OUT"],
    ["hidden", { hidden: true }, "OFFER_UNAVAILABLE"],
    ["pending review", { reviewStatus: "PENDING" }, "OFFER_UNAVAILABLE"],
    ["rejected", { reviewStatus: "REJECTED" }, "OFFER_UNAVAILABLE"],
    ["deleted", { deletedAt: now }, "OFFER_UNAVAILABLE"],
  ] as [string, Partial<CartOffer>, string | null][])("%s", (_name, overrides, expected) => {
    expect(checkOffer(offer(overrides), now)).toBe(expected);
  });
});

describe("checkOptions", () => {
  const size = { id: "size", required: true, minSelect: 1, maxSelect: 1, valueIds: ["s", "l"] };
  const extras = {
    id: "extras",
    required: false,
    minSelect: 2,
    maxSelect: 3,
    valueIds: ["e1", "e2", "e3", "e4"],
  };

  it.each([
    [["s"], null],
    [[], "OPTION_TOO_FEW"],
    [["s", "l"], "OPTION_TOO_MANY"],
    [["s", "e1"], "OPTION_TOO_FEW"],
    [["s", "e1", "e2"], null],
    [["s", "e1", "e2", "e3"], null],
    [["s", "e1", "e2", "e3", "e4"], "OPTION_TOO_MANY"],
    [["s", "unknown"], "OPTION_INVALID"],
    [["s", "s"], "OPTION_INVALID"],
  ])("%j -> %s", (selected, expected) => {
    expect(checkOptions([size, extras], selected)).toBe(expected);
  });

  it("requires a choice in a required group even if minSelect is 0", () => {
    expect(checkOptions([{ ...size, minSelect: 0 }], [])).toBe("OPTION_TOO_FEW");
  });
});

describe("checkCart", () => {
  const item = (overrides: Partial<CartOffer> = {}) => ({
    offer: offer(overrides),
    optionGroups: [],
    selectedValueIds: [],
  });

  it("accepts several offers from one store", () => {
    expect(checkCart([item(), item()], now)).toEqual({ ok: true });
  });

  it("rejects empty and mixed-store carts", () => {
    expect(checkCart([], now)).toEqual({ ok: false, code: "CART_EMPTY" });
    expect(checkCart([item(), item({ brandId: "b" })], now)).toEqual({
      ok: false,
      code: "CART_MIXED_STORES",
      itemIndex: 1,
    });
  });

  it("points at the offending item", () => {
    expect(checkCart([item(), item({ soldOut: true })], now)).toEqual({
      ok: false,
      code: "OFFER_SOLD_OUT",
      itemIndex: 1,
    });
    expect(checkCart([{ ...item(), selectedValueIds: ["x"] }], now)).toEqual({
      ok: false,
      code: "OPTION_INVALID",
      itemIndex: 0,
    });
  });
});
