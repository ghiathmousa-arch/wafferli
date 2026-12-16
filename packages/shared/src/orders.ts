import { z } from "zod";
import { idSchema, noteSchema } from "./fields";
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

const orderBase = z.object({
  branchId: idSchema,
  items: z.array(orderItemSchema).min(1, "سلتك فاضية").max(50),
  notes: noteSchema.optional(),
  /** What the customer saw, only to detect a price change. Never used as a price. */
  expectedTotal: z.int().nonnegative(),
});

export const createOrderSchema = z.discriminatedUnion("fulfillment", [
  orderBase.extend({ fulfillment: z.literal("DELIVERY"), addressId: idSchema }),
  orderBase.extend({ fulfillment: z.literal("PICKUP") }),
]);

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
export type StoreTransitionInput = z.input<typeof storeTransitionSchema>;
