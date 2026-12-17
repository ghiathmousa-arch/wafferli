import { z } from "zod";
import type { DeliveryView, LoyaltyView, OpenView } from "./catalog";
import type { ErrorCode } from "./errors";
import { idSchema, lineSchema, noteSchema, phoneSchema } from "./fields";
import { pageSchema } from "./paging";
import {
  REJECT_REASONS,
  RESPONSIBILITIES,
  STORE_CANCEL_REASONS,
  type OrderReason,
  type RejectReasonCode,
  type StoreCancelReasonCode,
} from "./reasons";

export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
export const idempotencyKeySchema = z.uuid();

const orderItemSchema = z.object({
  offerId: idSchema,
  quantity: z.int().min(1).max(50),
  optionValueIds: z.array(idSchema).max(50).default([]),
});

/** A cart holds offers of one store; the server picks the store's branch itself. */
const cartFields = {
  storeId: idSchema,
  items: z.array(orderItemSchema).min(1, "سلتك فاضية").max(50),
};

/** "عنوان جديد", typed at checkout instead of choosing a saved one. */
export const checkoutAddressSchema = z.object({
  areaId: idSchema,
  details: lineSchema(5, 200, "اكتب الشارع والبناء والطابق"),
  landmark: lineSchema(2, 100, "اكتب أقرب معلم").nullable().default(null),
});

export const FULFILLMENTS = ["DELIVERY", "PICKUP"] as const;

/**
 * POST /me/orders/quote: the invoice for the cart and checkout screens. For
 * delivery, send a saved address, or only the area while a new one is typed.
 */
export const quoteOrderSchema = z.object({
  ...cartFields,
  fulfillment: z.enum(FULFILLMENTS),
  addressId: idSchema.optional(),
  areaId: idSchema.optional(),
});

const orderBase = z.object({
  ...cartFields,
  notes: noteSchema.optional(),
  /** "رقم التواصل"; the account's phone when left out. */
  contactPhone: phoneSchema.optional(),
  /** What the customer saw, only to detect a price change. Never used as a price. */
  expectedTotal: z.int().nonnegative(),
});

/** POST /me/orders, with an Idempotency-Key header. */
export const createOrderSchema = z.discriminatedUnion("fulfillment", [
  orderBase
    .extend({
      fulfillment: z.literal("DELIVERY"),
      /** A saved address of the customer... */
      addressId: idSchema.optional(),
      /** ...or a new one. Exactly one of the two. */
      address: checkoutAddressSchema.optional(),
    })
    .refine((input) => (input.addressId === undefined) !== (input.address === undefined), {
      path: ["addressId"],
      message: "اختار عنوان التوصيل",
    }),
  orderBase.extend({ fulfillment: z.literal("PICKUP") }),
]);

/** Before the store accepts only. */
export const cancelOrderSchema = z.object({ note: noteSchema.optional() });

/** "الحالية" holds what is still moving, waiting for "وصلك طلبك؟" included. */
export const ORDER_TABS = ["current", "past"] as const;
export const myOrdersQuerySchema = pageSchema.extend({
  tab: z.enum(ORDER_TABS).default("current"),
});

const codes = <T extends string>(reasons: Record<T, OrderReason>) =>
  z.enum(Object.keys(reasons) as [T, ...T[]], "لازم تختار السبب");

const requireNote =
  <T extends string>(reasons: Record<T, OrderReason>) =>
  (input: { reason: T; note?: string | undefined }) =>
    !reasons[input.reason].noteRequired || Boolean(input.note);

const noteMissing = { path: ["note"], message: "اكتب السبب" };

/** What a store may send to POST /store/orders/:id/transition. */
export const storeTransitionSchema = z.discriminatedUnion("to", [
  z.object({
    to: z.enum(["ACCEPTED", "READY", "OUT_FOR_DELIVERY", "HANDED_OVER", "NOT_RECEIVED"]),
  }),
  z
    .object({
      to: z.literal("REJECTED"),
      reason: codes<RejectReasonCode>(REJECT_REASONS),
      note: noteSchema.optional(),
    })
    .refine(requireNote<RejectReasonCode>(REJECT_REASONS), noteMissing),
  z
    .object({
      to: z.literal("CANCELLED_BY_STORE"),
      reason: codes<StoreCancelReasonCode>(STORE_CANCEL_REASONS),
      note: noteSchema.optional(),
    })
    .refine(requireNote<StoreCancelReasonCode>(STORE_CANCEL_REASONS), noteMissing),
]);

/** An admin may change the responsible party of an order event, whatever the reason said. */
export const overrideResponsibilitySchema = z.object({
  responsibility: z.enum(RESPONSIBILITIES),
  note: noteSchema.min(1, "اكتب السبب"),
});

/** "وصلك طلبك؟" */
export const confirmOrderSchema = z.object({ received: z.boolean() });

export type CreateOrderInput = z.input<typeof createOrderSchema>;
export type QuoteOrderInput = z.input<typeof quoteOrderSchema>;
export type CancelOrderInput = z.input<typeof cancelOrderSchema>;
export type StoreTransitionInput = z.input<typeof storeTransitionSchema>;

// ── Answers ──

export interface QuoteProblem {
  code: ErrorCode;
  /** Arabic, ready to show. */
  message: string;
  /** Which cart item, when it is about one. */
  itemIndex?: number;
}

export interface QuoteLine {
  /** Position in the cart that was sent. */
  index: number;
  offerId: string;
  title: string;
  imageUrl: string | null;
  /** priceAfter plus the chosen options. */
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  options: { group: string; value: string; extraPrice: number }[];
}

/** The invoice of POST /me/orders/quote. `total` is what to send back as expectedTotal. */
export interface OrderQuote {
  store: {
    id: string;
    name: string;
    logoUrl: string | null;
    areaName: string;
    address: string;
    open: OpenView;
  };
  fulfillment: "DELIVERY" | "PICKUP";
  lines: QuoteLine[];
  subtotal: number;
  loyaltyDiscount: number;
  deliveryFee: number;
  total: number;
  /** The reward this order gets: "خصم الولاء · الطلب رقم 3". */
  loyaltyReward: {
    type: "PERCENT" | "FREE_DELIVERY";
    percent: number | null;
    maxDiscount: number | null;
    orderNumber: number;
  } | null;
  /** For the cart: "هالطلب رقم 3، رح ياخد خصم 20%". Null without a program. */
  loyalty: LoyaltyView | null;
  delivery: DeliveryView;
  /** The area the fee is for, when there is one. */
  area: { id: string; name: string } | null;
  minOrder: number;
  /** "باقيلك 50 ل.س"; 0 when the minimum is reached. */
  missingForMinOrder: number;
  acceptedPayments: string[];
  policyText: string | null;
  /** Empty when the order can be placed as it is. */
  problems: QuoteProblem[];
  canPlace: boolean;
}

export interface OrderAddressSnapshot {
  label: string | null;
  area: { id: string; name: string };
  details: string;
  landmark: string | null;
  contactPhone: string;
}

export interface OrderView {
  id: string;
  /** "#1042" */
  number: number;
  status: OrderStatusCode;
  fulfillment: "DELIVERY" | "PICKUP";
  store: { id: string; name: string; logoUrl: string | null; phone: string };
  /** Delivery: where to. Pickup: only the contact phone. */
  address: OrderAddressSnapshot | { contactPhone: string } | null;
  notes: string | null;
  items: {
    id: string;
    offerId: string;
    title: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    options: { group: string; value: string; extraPrice: number }[];
  }[];
  subtotal: number;
  loyaltyDiscount: number;
  loyaltyRewardType: "PERCENT" | "FREE_DELIVERY" | null;
  deliveryFee: number;
  total: number;
  createdAt: string;
  /** Only while the store has not accepted yet. */
  canCancel: boolean;
  /** Oldest first. */
  events: { status: OrderStatusCode; at: string; reason: string | null }[];
}

/** A row of "طلباتي". */
export interface OrderListItem {
  id: string;
  number: number;
  status: OrderStatusCode;
  fulfillment: "DELIVERY" | "PICKUP";
  store: { id: string; name: string; logoUrl: string | null };
  /** For "2 شاورما عربي، 1 بطاطا". */
  items: { title: string; quantity: number }[];
  total: number;
  createdAt: string;
  /** Why it was rejected or cancelled, when a reason was given. */
  reason: string | null;
  hasComplaint: boolean;
}

export type OrderStatusCode =
  | "NEW"
  | "ACCEPTED"
  | "REJECTED"
  | "CANCELLED_BY_CUSTOMER"
  | "AUTO_CANCELLED"
  | "READY"
  | "OUT_FOR_DELIVERY"
  | "HANDED_OVER"
  | "NOT_RECEIVED"
  | "CANCELLED_BY_STORE"
  | "CONFIRMED"
  | "DISPUTED";
