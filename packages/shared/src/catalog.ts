import { z } from "zod";
import { idSchema } from "./fields";
import { pageSchema } from "./paging";

/** "true" or "1" in a query string. */
const flagSchema = z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");

/** GET /public/home. The category chip narrows every section. */
export const homeQuerySchema = z.object({ category: idSchema.optional() });

/**
 * The "عرض الكل" behind each home section, and a store's offers.
 * ending: ends before midnight today, soonest first. strong: biggest discount
 * first. new: newest first. all: soonest end first.
 */
export const OFFER_SECTIONS = ["ending", "strong", "new", "all"] as const;
export type OfferSection = (typeof OFFER_SECTIONS)[number];

export const offerListQuerySchema = pageSchema.extend({
  section: z.enum(OFFER_SECTIONS).default("all"),
  category: idSchema.optional(),
  store: idSchema.optional(),
});

export const SEARCH_TYPES = ["offers", "stores"] as const;
export const SEARCH_SORTS = ["relevance", "price_low", "price_high", "discount", "ending"] as const;
/** The discount chips of the search screen. */
export const SEARCH_MIN_DISCOUNTS = ["20", "40", "60"] as const;

/** GET /public/search. Both tabs get their counts; `type` says which one gets the items. */
export const searchQuerySchema = pageSchema.extend({
  q: z.string().trim().min(1, "اكتب شو بدك تدوّر").max(60),
  type: z.enum(SEARCH_TYPES).default("offers"),
  category: idSchema.optional(),
  minDiscount: z.enum(SEARCH_MIN_DISCOUNTS).transform(Number).optional(),
  minPrice: z.coerce.number().int().min(0).max(10_000_000).optional(),
  maxPrice: z.coerce.number().int().min(0).max(10_000_000).optional(),
  /** "فيه توصيل": the store delivers, to `area` when it is given. */
  delivery: flagSchema.optional(),
  area: idSchema.optional(),
  sort: z.enum(SEARCH_SORTS).default("relevance"),
});

/** GET /public/stores, the stores tab. */
export const storeListQuerySchema = pageSchema.extend({
  q: z.string().trim().max(60).optional(),
  category: idSchema.optional(),
  /** "مفتوح هلأ" */
  openNow: flagSchema.optional(),
  /** "بيوصّل لمنطقتي": an area id, usually from the customer's address. */
  deliversTo: idSchema.optional(),
});

export type HomeQuery = z.input<typeof homeQuerySchema>;
export type OfferListQuery = z.input<typeof offerListQuerySchema>;
export type SearchQuery = z.input<typeof searchQuerySchema>;
export type StoreListQuery = z.input<typeof storeListQuerySchema>;

// ── Answers ──
// Dates are ISO strings. Money is whole new Syrian lira.

/** Whether a store takes orders now, worded for the customer. */
export interface OpenView {
  isOpen: boolean;
  /** "مفتوح" or "مغلق" */
  label: string;
  /** Only when closed: "بيفتح الساعة 10", "بيفتح بكرا الساعة 10"... */
  opensHint: string | null;
  /** "HH:mm" when the current shift ends. */
  closesAt: string | null;
}

/** The two offer cards (OfferCardCompact and OfferCardWide). */
export interface OfferCard {
  id: string;
  title: string;
  /** 400px wide. */
  imageUrl: string | null;
  kind: "DISCOUNT" | "FIXED";
  priceBefore: number | null;
  priceAfter: number;
  /** 0 for FIXED offers. */
  discountPercent: number;
  endsAt: string | null;
  /** "باقي 5 ساعات"; null without an end date. */
  timeLeft: string | null;
  soldOut: boolean;
  store: { id: string; name: string; areaName: string; open: OpenView };
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** ShopAvatar with its name and state. */
export interface StoreCard {
  id: string;
  name: string;
  /** 160px wide. */
  logoUrl: string | null;
  categoryName: string;
  areaName: string;
  open: OpenView;
  /** Offers a customer can see now. */
  liveOfferCount: number;
  /** Only for a signed-in customer. */
  following?: boolean;
}

export type HomeSlide =
  | {
      type: "DAILY";
      /** DailyFeature of today: "يوم المطاعم بوفرلي". */
      category: { id: string; name: string; icon: string };
      offerCount: number;
      imageUrl: string | null;
    }
  | { type: "OFFER"; offer: OfferCard };

export interface HomeData {
  categories: { id: string; name: string; icon: string }[];
  slider: HomeSlide[];
  /** "بيخلصوا اليوم". Ask GET /public/offers?section=ending&cursor=... for more. */
  endingToday: Page<OfferCard>;
  /** "أقوى الخصومات", section=strong. */
  strongest: Page<OfferCard>;
  /** "وصل جديد", section=new. */
  fresh: Page<OfferCard>;
  /** "المحلات", most offers first. GET /public/stores for more. */
  stores: Page<StoreCard>;
  /** Reserved for paid placements; always empty for now. */
  featured: OfferCard[];
}

export interface DeliveryView {
  mode: "ALL_DAMASCUS" | "ZONES" | "PICKUP_ONLY";
  /** Picking up at the store is always possible. */
  pickup: true;
  /** The store paused delivery for now. */
  paused: boolean;
  /** ALL_DAMASCUS only. */
  flatFee: number | null;
  /** ZONES only, in the admin's area order. */
  zones: { areaId: string; areaName: string; fee: number }[];
  minOrder: number;
}

/** Where a signed-in customer stands in a store's loyalty program. */
export interface LoyaltyView {
  everyN: number;
  rewardType: "PERCENT" | "FREE_DELIVERY";
  percent: number | null;
  maxDiscount: number | null;
  /** Orders that count so far. */
  count: number;
  /** Which order in the cycle the next one is: "هالطلب رقم 3". */
  nextOrderNumber: number;
  /** "باقي طلب واحد": orders still before the rewarded one. */
  ordersBeforeReward: number;
  nextOrderRewarded: boolean;
}

/** The store's program as anybody sees it. */
export interface LoyaltyProgramView {
  everyN: number;
  rewardType: "PERCENT" | "FREE_DELIVERY";
  percent: number | null;
  maxDiscount: number | null;
}

export interface StoreSummary {
  id: string;
  name: string;
  logoUrl: string | null;
  areaName: string;
  address: string;
  open: OpenView;
}

export interface OfferDetails extends Omit<OfferCard, "store"> {
  description: string | null;
  /** 800px wide. */
  imageLargeUrl: string | null;
  /** priceBefore - priceAfter, for "وفّرت 150 ل.س"; 0 for FIXED. */
  saving: number;
  /** Not sold out, and the store takes orders now. */
  canOrder: boolean;
  optionGroups: {
    id: string;
    name: string;
    required: boolean;
    minSelect: number;
    maxSelect: number;
    values: { id: string; name: string; extraPrice: number }[];
  }[];
  store: StoreSummary;
  delivery: DeliveryView;
  policyText: string | null;
  acceptedPayments: string[];
  /** Only for a signed-in customer. */
  viewer?: { following: boolean; loyalty: LoyaltyView | null };
}

export interface StoreDetails extends StoreSummary {
  /** The newest offer's picture, 800px wide; for the top of the page. */
  coverUrl: string | null;
  categoryName: string;
  /** For the "اتصل" button. */
  phone: string;
  /** Damascus time, the whole week. */
  hours: { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }[];
  /** Null until 5 customers have rated it. */
  rating: { average: number; count: number } | null;
  delivery: DeliveryView;
  policyText: string | null;
  acceptedPayments: string[];
  loyaltyProgram: LoyaltyProgramView | null;
  liveOfferCount: number;
  /** The first page; GET /public/offers?store=<id>&cursor=... for more. */
  offers: Page<OfferCard>;
  viewer?: { following: boolean; loyalty: LoyaltyView | null };
}

export interface SearchData<T extends "offers" | "stores" = "offers" | "stores"> {
  /** For the tab titles: "عروض (4)" and "محلات (3)". */
  counts: { offers: number; stores: number };
  items: T extends "offers" ? OfferCard[] : StoreCard[];
}
