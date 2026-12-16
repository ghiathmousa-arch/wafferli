import { describe, expect, it } from "vitest";
import {
  checkOfferContent,
  checkOptionGroup,
  offerNeedsReview,
  type OfferContent,
} from "./offer-rules";

const now = new Date("2026-12-17T10:00:00Z");
const offer: OfferContent = {
  title: "بيتزا",
  description: null,
  imageUrl: null,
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
  ])("refuses %o: %s", (change, rule) => {
    expect(checkOfferContent({ ...offer, ...change }, now)?.rule).toBe(rule);
  });
});

describe("offerNeedsReview", () => {
  it("ignores a save without changes", () => {
    const same = {
      ...offer,
      startsAt: new Date(offer.startsAt),
      endsAt: new Date(offer.endsAt ?? 0),
      optionGroupIds: ["a", "b"],
    };
    expect(offerNeedsReview(offer, same)).toBe(false);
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
    expect(offerNeedsReview(offer, { ...offer, ...change })).toBe(true);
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
