import type { BrandStatus } from "./open-hours";

/**
 * Stores whose offers customers can see. An INACTIVE store keeps its offers on
 * show, but getOpenState never lets it take orders. PENDING stores were never
 * approved; SUSPENDED and CLOSED ones are hidden by an admin.
 */
export const VISIBLE_BRAND_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "UNDER_REVIEW",
] as const satisfies readonly BrandStatus[];

export function isStoreVisible(store: { status: BrandStatus; deletedAt: Date | null }): boolean {
  return (
    store.deletedAt === null && (VISIBLE_BRAND_STATUSES as readonly string[]).includes(store.status)
  );
}

export interface VisibleOfferInput {
  reviewStatus: "PENDING" | "APPROVED" | "REJECTED";
  hidden: boolean;
  deletedAt: Date | null;
  startsAt: Date;
  /** null = no end date */
  endsAt: Date | null;
  brand: { status: BrandStatus; deletedAt: Date | null };
}

/**
 * May a customer see this offer? Sold-out offers stay visible with their flag;
 * whether they can be ordered is a separate question (see checkOffer).
 */
export function isOfferVisible(offer: VisibleOfferInput, now: Date): boolean {
  return (
    offer.deletedAt === null &&
    !offer.hidden &&
    offer.reviewStatus === "APPROVED" &&
    offer.startsAt <= now &&
    (offer.endsAt === null || now < offer.endsAt) &&
    isStoreVisible(offer.brand)
  );
}

/**
 * 500 → 400 is 20. Rounded down, so that a store never promises more than it
 * gives. Integer arithmetic: (29 / 100) * 100 is 28.999... in floating point.
 */
export function discountPercent(priceBefore: number | null, priceAfter: number): number {
  if (priceBefore === null || priceBefore <= 0 || priceAfter >= priceBefore) return 0;
  return Math.floor(((priceBefore - priceAfter) * 100) / priceBefore);
}

/** A rating shows only once this many customers have rated the store. */
export const MIN_RATINGS_SHOWN = 5;

/** null below MIN_RATINGS_SHOWN; the average has one decimal, rounded half up. */
export function publicRating(
  count: number,
  starsSum: number,
): { average: number; count: number } | null {
  if (count < MIN_RATINGS_SHOWN) return null;
  return { average: Math.round((starsSum / count) * 10) / 10, count };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

interface Noun {
  one: string;
  two: string;
  /** 3 to 10 */
  few: string;
  /** 0, 11 and more */
  many: string;
}

const NOUNS = {
  minute: { one: "دقيقة", two: "دقيقتين", few: "دقايق", many: "دقيقة" },
  hour: { one: "ساعة", two: "ساعتين", few: "ساعات", many: "ساعة" },
  day: { one: "يوم", two: "يومين", few: "أيام", many: "يوم" },
  week: { one: "أسبوع", two: "أسبوعين", few: "أسابيع", many: "أسبوع" },
  month: { one: "شهر", two: "شهرين", few: "شهور", many: "شهر" },
} as const satisfies Record<string, Noun>;

/** countWords(2, "hour") → "ساعتين"; countWords(5, "hour") → "5 ساعات" */
export function countWords(value: number, noun: keyof typeof NOUNS): string {
  const { one, two, few, many } = NOUNS[noun];
  if (value === 1) return one;
  if (value === 2) return two;
  const lastTwo = value % 100;
  return `${value} ${lastTwo >= 3 && lastTwo <= 10 ? few : many}`;
}

/**
 * "باقي 5 ساعات", in the largest unit that fits, as on the offer cards. Null
 * without an end date or once it has passed.
 */
export function timeLeftLabel(endsAt: Date | null, now: Date): string | null {
  if (endsAt === null) return null;
  const ms = endsAt.getTime() - now.getTime();
  if (ms <= 0) return null;
  if (ms < HOUR) return `باقي ${countWords(Math.max(1, Math.floor(ms / MINUTE)), "minute")}`;
  if (ms < DAY) return `باقي ${countWords(Math.floor(ms / HOUR), "hour")}`;
  const days = Math.floor(ms / DAY);
  if (days < 7) return `باقي ${countWords(days, "day")}`;
  if (days < 30) return `باقي ${countWords(Math.floor(days / 7), "week")}`;
  return `باقي ${countWords(Math.floor(days / 30), "month")}`;
}
