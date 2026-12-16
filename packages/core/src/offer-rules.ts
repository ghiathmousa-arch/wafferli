import { assertInteger } from "./assert";

/** What customers see and admins approve. Availability (sold out, hidden) is not part of it. */
export interface OfferContent {
  title: string;
  description: string | null;
  imageUrl: string | null;
  kind: "DISCOUNT" | "FIXED";
  /** Only for DISCOUNT. */
  priceBefore: number | null;
  priceAfter: number;
  startsAt: Date;
  /** null = no end date */
  endsAt: Date | null;
  /** In display order. */
  optionGroupIds: readonly string[];
}

export type OfferField = "priceBefore" | "priceAfter" | "endsAt";
export type OfferRule =
  | "PRICE_TOO_LOW"
  | "PRICE_BEFORE_REQUIRED"
  | "PRICE_BEFORE_NOT_ALLOWED"
  | "NOT_A_DISCOUNT"
  | "ENDS_BEFORE_START"
  | "ALREADY_ENDED";

/** The first broken rule, or null. */
export function checkOfferContent(
  offer: Pick<OfferContent, "kind" | "priceBefore" | "priceAfter" | "startsAt" | "endsAt">,
  now: Date,
): { field: OfferField; rule: OfferRule } | null {
  const { kind, priceBefore, priceAfter, startsAt, endsAt } = offer;
  if (priceAfter < 1) return { field: "priceAfter", rule: "PRICE_TOO_LOW" };
  if (kind === "DISCOUNT") {
    if (priceBefore === null) return { field: "priceBefore", rule: "PRICE_BEFORE_REQUIRED" };
    if (priceBefore <= priceAfter) return { field: "priceBefore", rule: "NOT_A_DISCOUNT" };
  } else if (priceBefore !== null) {
    return { field: "priceBefore", rule: "PRICE_BEFORE_NOT_ALLOWED" };
  }
  if (endsAt !== null) {
    if (endsAt <= startsAt) return { field: "endsAt", rule: "ENDS_BEFORE_START" };
    if (endsAt <= now) return { field: "endsAt", rule: "ALREADY_ENDED" };
  }
  return null;
}

/** True when an admin has to look at the offer again, whatever its status was. */
export function offerNeedsReview(before: OfferContent, after: OfferContent): boolean {
  return (
    before.title !== after.title ||
    before.description !== after.description ||
    before.imageUrl !== after.imageUrl ||
    before.kind !== after.kind ||
    before.priceBefore !== after.priceBefore ||
    before.priceAfter !== after.priceAfter ||
    before.startsAt.getTime() !== after.startsAt.getTime() ||
    before.endsAt?.getTime() !== after.endsAt?.getTime() ||
    before.optionGroupIds.join() !== after.optionGroupIds.join()
  );
}

export type OptionGroupRule = "REQUIRED_NEEDS_MIN" | "MIN_ABOVE_MAX" | "MAX_ABOVE_VALUES";

/** Catches groups that no customer could ever complete. See checkOptions for the other side. */
export function checkOptionGroup(group: {
  required: boolean;
  minSelect: number;
  maxSelect: number;
  valueCount: number;
}): OptionGroupRule | null {
  if (group.required && group.minSelect < 1) return "REQUIRED_NEEDS_MIN";
  if (group.minSelect > group.maxSelect) return "MIN_ABOVE_MAX";
  if (group.maxSelect > group.valueCount) return "MAX_ABOVE_VALUES";
  return null;
}

export const OFFER_STATES = [
  "PENDING",
  "REJECTED",
  "HIDDEN",
  "EXPIRED",
  "SOLD_OUT",
  "SCHEDULED",
  "LIVE",
] as const;
export type OfferState = (typeof OFFER_STATES)[number];

/** The one label a store sees on its offer. Only LIVE offers can be ordered. */
export function offerState(
  offer: {
    reviewStatus: "PENDING" | "APPROVED" | "REJECTED";
    hidden: boolean;
    soldOut: boolean;
    startsAt: Date;
    endsAt: Date | null;
  },
  now: Date,
): OfferState {
  if (offer.reviewStatus !== "APPROVED") return offer.reviewStatus;
  if (offer.hidden) return "HIDDEN";
  if (offer.endsAt !== null && now >= offer.endsAt) return "EXPIRED";
  if (offer.soldOut) return "SOLD_OUT";
  return now < offer.startsAt ? "SCHEDULED" : "LIVE";
}

export interface OfferPrices {
  priceBefore: number | null;
  priceAfter: number;
}

/**
 * Moves both prices by the same percentage, rounding down, so a discount stays
 * the discount it was. Returns null when the result would not be a valid offer,
 * which happens only to very small prices.
 */
export function changePrices(prices: OfferPrices, percent: number): OfferPrices | null {
  assertInteger(percent, "percent", -99);
  const change = (price: number) => Math.floor((price * (100 + percent)) / 100);
  const priceBefore = prices.priceBefore === null ? null : change(prices.priceBefore);
  const priceAfter = change(prices.priceAfter);
  if (priceAfter < 1 || (priceBefore !== null && priceBefore <= priceAfter)) return null;
  return { priceBefore, priceAfter };
}
