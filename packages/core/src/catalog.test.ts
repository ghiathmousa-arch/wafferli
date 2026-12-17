import { describe, expect, it } from "vitest";
import {
  countWords,
  discountPercent,
  isOfferVisible,
  isStoreVisible,
  publicRating,
  timeLeftLabel,
  VISIBLE_BRAND_STATUSES,
  type VisibleOfferInput,
} from "./catalog";
import type { BrandStatus } from "./open-hours";

const now = new Date("2026-12-18T12:00:00Z");
const HOUR = 3_600_000;
const later = (hours: number) => new Date(now.getTime() + hours * HOUR);

const offer = (overrides: Partial<VisibleOfferInput> = {}): VisibleOfferInput => ({
  reviewStatus: "APPROVED",
  hidden: false,
  deletedAt: null,
  startsAt: later(-1),
  endsAt: later(5),
  brand: { status: "ACTIVE", deletedAt: null },
  ...overrides,
});

describe("isOfferVisible", () => {
  it("shows an approved offer inside its dates", () => {
    expect(isOfferVisible(offer(), now)).toBe(true);
    expect(isOfferVisible(offer({ endsAt: null }), now)).toBe(true);
  });

  it.each([
    ["pending review", { reviewStatus: "PENDING" as const }],
    ["rejected", { reviewStatus: "REJECTED" as const }],
    ["hidden by the store", { hidden: true }],
    ["deleted", { deletedAt: later(-2) }],
    ["not started yet", { startsAt: later(1) }],
    ["ended", { endsAt: later(-0.5) }],
    ["ending exactly now", { endsAt: now }],
  ])("hides an offer that is %s", (_, overrides) => {
    expect(isOfferVisible(offer(overrides), now)).toBe(false);
  });

  it("starts showing at the exact start time", () => {
    expect(isOfferVisible(offer({ startsAt: now }), now)).toBe(true);
  });

  it.each<[BrandStatus, boolean]>([
    ["ACTIVE", true],
    ["INACTIVE", true],
    ["UNDER_REVIEW", true],
    ["PENDING", false],
    ["SUSPENDED", false],
    ["CLOSED", false],
  ])("store %s -> visible %s", (status, expected) => {
    expect(isOfferVisible(offer({ brand: { status, deletedAt: null } }), now)).toBe(expected);
    expect(isStoreVisible({ status, deletedAt: null })).toBe(expected);
  });

  it("hides offers of a deleted store", () => {
    expect(isOfferVisible(offer({ brand: { status: "ACTIVE", deletedAt: now } }), now)).toBe(false);
  });

  it("keeps the list and the rule in step", () => {
    expect([...VISIBLE_BRAND_STATUSES].sort()).toEqual(["ACTIVE", "INACTIVE", "UNDER_REVIEW"]);
  });
});

describe("discountPercent", () => {
  it.each([
    [500, 400, 20],
    [110, 85, 22], // 22.7, rounded down
    [2000, 1100, 45],
    [100, 71, 29], // 28.999... with floating point division first
    [null, 400, 0],
    [400, 400, 0],
    [0, 0, 0],
  ])("%s -> %s is %s%%", (before, after, expected) => {
    expect(discountPercent(before, after)).toBe(expected);
  });
});

describe("publicRating", () => {
  it("stays hidden below five ratings", () => {
    expect(publicRating(0, 0)).toBeNull();
    expect(publicRating(4, 20)).toBeNull();
  });

  it("shows the average with one decimal from five ratings", () => {
    expect(publicRating(5, 23)).toEqual({ average: 4.6, count: 5 });
    expect(publicRating(38, 175)).toEqual({ average: 4.6, count: 38 });
    expect(publicRating(6, 25)).toEqual({ average: 4.2, count: 6 });
  });
});

describe("timeLeftLabel", () => {
  it.each([
    [0.25, "باقي 15 دقيقة"],
    [1, "باقي ساعة"],
    [2, "باقي ساعتين"],
    [5.5, "باقي 5 ساعات"],
    [23.9, "باقي 23 ساعة"],
    [24, "باقي يوم"],
    [72, "باقي 3 أيام"],
    [24 * 7, "باقي أسبوع"],
    [24 * 14, "باقي أسبوعين"],
    [24 * 45, "باقي شهر"],
  ])("%s hours -> %s", (hours, expected) => {
    expect(timeLeftLabel(later(hours), now)).toBe(expected);
  });

  it("says nothing without an end, or after it", () => {
    expect(timeLeftLabel(null, now)).toBeNull();
    expect(timeLeftLabel(later(-1), now)).toBeNull();
  });

  it("counts in Arabic", () => {
    expect(countWords(11, "day")).toBe("11 يوم");
    expect(countWords(103, "day")).toBe("103 أيام");
  });
});
