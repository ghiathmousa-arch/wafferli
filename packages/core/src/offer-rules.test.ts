import { describe, expect, it } from "vitest";
import { checkOffer } from "./cart";
import {
  changePrices,
  checkOfferContent,
  checkOptionGroup,
  offerChanges,
  offerState,
  type OfferContent,
} from "./offer-rules";

const now = new Date("2026-12-17T10:00:00Z");
const offer: OfferContent = {
  title: "بيتزا",
  description: null,
  imageUrl: "https://x/old.webp",
  kind: "DISCOUNT",
  priceBefore: 500,
  priceAfter: 400,
  startsAt: new Date("2026-12-17T08:00:00Z"),
  endsAt: new Date("2026-12-20T08:00:00Z"),
  optionGroupIds: ["a", "b"],
};

describe("checkOfferContent", () => {
  it.each<[string, Partial<OfferContent>]>([
    ["a discount", {}],
    ["no end date", { endsAt: null }],
    ["a fixed price", { kind: "FIXED", priceBefore: null }],
    ["a future offer", { startsAt: new Date("2026-12-19T08:00:00Z") }],
  ])("accepts %s", (_name, change) => {
    expect(checkOfferContent({ ...offer, ...change }, now)).toBeNull();
  });

  it.each<[Partial<OfferContent>, string]>([
    [{ priceAfter: 0 }, "PRICE_TOO_LOW"],
    [{ priceBefore: null }, "PRICE_BEFORE_REQUIRED"],
    [{ priceBefore: 400 }, "NOT_A_DISCOUNT"],
    [{ priceBefore: 399 }, "NOT_A_DISCOUNT"],
    [{ kind: "FIXED" }, "PRICE_BEFORE_NOT_ALLOWED"],
    [{ endsAt: offer.startsAt }, "ENDS_BEFORE_START"],
    [{ endsAt: new Date("2026-12-17T09:00:00Z") }, "ALREADY_ENDED"],
    [{ endsAt: now }, "ALREADY_ENDED"],
    [{ imageUrl: null }, "IMAGE_REQUIRED"],
  ])("refuses %o: %s", (change, rule) => {
    expect(checkOfferContent({ ...offer, ...change }, now)?.rule).toBe(rule);
  });
});

describe("offerChanges", () => {
  it("ignores a save without changes", () => {
    const same = {
      ...offer,
      startsAt: new Date(offer.startsAt),
      endsAt: new Date(offer.endsAt ?? 0),
      optionGroupIds: ["a", "b"],
    };
    expect(offerChanges(offer, same)).toBeNull();
  });

  it.each<Partial<OfferContent>>([
    { title: "بيتزا كبيرة" },
    { description: "جديد" },
    { imageUrl: "https://x" },
    { kind: "FIXED" },
    { priceBefore: 501 },
    { priceAfter: 399 },
    { startsAt: now },
    { endsAt: null },
    { optionGroupIds: ["a"] },
    { optionGroupIds: ["b", "a"] },
  ])("notices %o", (change) => {
    expect(offerChanges(offer, { ...offer, ...change })).toMatchObject(change);
  });

  it("keeps fields together that only fit together", () => {
    expect(offerChanges(offer, { ...offer, priceAfter: 350 })).toEqual({
      kind: "DISCOUNT",
      priceBefore: 500,
      priceAfter: 350,
    });
    expect(offerChanges(offer, { ...offer, endsAt: null, title: "جديد" })).toEqual({
      title: "جديد",
      startsAt: offer.startsAt,
      endsAt: null,
    });
  });
});

it("refuses option groups that nobody could complete", () => {
  const group = { required: true, minSelect: 1, maxSelect: 2, valueCount: 3 };
  expect(checkOptionGroup(group)).toBeNull();
  expect(checkOptionGroup({ ...group, required: false, minSelect: 0 })).toBeNull();
  expect(checkOptionGroup({ ...group, minSelect: 0 })).toBe("REQUIRED_NEEDS_MIN");
  expect(checkOptionGroup({ ...group, minSelect: 3 })).toBe("MIN_ABOVE_MAX");
  expect(checkOptionGroup({ ...group, maxSelect: 4 })).toBe("MAX_ABOVE_VALUES");
});

describe("offerState", () => {
  const approved = {
    reviewStatus: "APPROVED" as const,
    hidden: false,
    soldOut: false,
    startsAt: new Date("2026-12-17T08:00:00Z"),
    endsAt: null as Date | null,
  };
  const past = new Date("2026-12-17T09:00:00Z");
  const future = new Date("2026-12-18T00:00:00Z");

  it.each([
    ["LIVE", {}],
    ["LIVE", { startsAt: now }],
    ["SCHEDULED", { startsAt: future }],
    ["SOLD_OUT", { soldOut: true }],
    ["EXPIRED", { soldOut: true, endsAt: past }],
    ["EXPIRED", { endsAt: now }],
    ["HIDDEN", { hidden: true, endsAt: past }],
    ["PENDING", { reviewStatus: "PENDING" as const, hidden: true }],
    ["REJECTED", { reviewStatus: "REJECTED" as const, endsAt: past }],
  ])("is %s for %o", (state, change) => {
    const offer = { ...approved, ...change };
    expect(offerState(offer, now)).toBe(state);
    // LIVE must mean exactly what the cart accepts.
    const inCart = checkOffer({ ...offer, brandId: "b", deletedAt: null }, now);
    expect(inCart === null).toBe(state === "LIVE");
  });
});

describe("changePrices", () => {
  it("moves both prices and rounds to the nearest 5 liras", () => {
    const prices = { priceBefore: 555, priceAfter: 399 };
    expect(changePrices(prices, 10)).toEqual({ priceBefore: 610, priceAfter: 440 });
    expect(changePrices(prices, -10)).toEqual({ priceBefore: 500, priceAfter: 360 });
    expect(changePrices({ priceBefore: null, priceAfter: 350 }, 7)).toEqual({
      priceBefore: null,
      priceAfter: 375,
    });
  });

  it("gives exact results where floating point would not", () => {
    expect(changePrices({ priceBefore: null, priceAfter: 100 }, 15)?.priceAfter).toBe(115);
    expect(changePrices({ priceBefore: null, priceAfter: 1_100 }, 10)?.priceAfter).toBe(1_210);
  });

  it("refuses results that are free or no longer a discount", () => {
    expect(changePrices({ priceBefore: null, priceAfter: 2 }, -50)).toBeNull();
    expect(changePrices({ priceBefore: 3, priceAfter: 2 }, -50)).toBeNull();
    expect(() => changePrices({ priceBefore: null, priceAfter: 10 }, 2.5)).toThrow(RangeError);
    expect(() => changePrices({ priceBefore: null, priceAfter: 10 }, -100)).toThrow(RangeError);
  });
});
