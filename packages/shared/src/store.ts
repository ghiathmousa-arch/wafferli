import { z } from "zod";
import { idSchema, lineSchema, moneySchema, storePhoneSchema, textSchema } from "./fields";

const brandFields = {
  name: lineSchema(2, 60, "اكتب اسم المحل"),
  categoryId: idSchema,
};
const branchFields = {
  address: lineSchema(5, 200, "اكتب العنوان"),
  areaId: idSchema,
  phone: storePhoneSchema,
};

/** Shown to customers only: payment happens between them and the store, outside the app. */
export const PAYMENT_METHODS = ["CASH", "SYRIATEL_CASH", "MTN_CASH", "SHAM_CASH"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Cash on delivery is always accepted. Saved without repeats, in the order above. */
export const acceptedPaymentsSchema = z
  .array(z.enum(PAYMENT_METHODS, "طريقة دفع مو معروفة"))
  .max(PAYMENT_METHODS.length * 2)
  .refine((methods) => methods.includes("CASH"), "الكاش عند الاستلام لازم يضل مقبول")
  .transform((methods) => PAYMENT_METHODS.filter((method) => methods.includes(method)));

/** First setup step. The rest has its own routes: settings, hours, zones. */
export const createStoreSchema = z.object({ ...brandFields, ...branchFields });

export const updateStoreSchema = z
  .object({
    ...brandFields,
    ...branchFields,
    minOrder: moneySchema,
    policyText: textSchema(5, 1000, "اكتب سياسة التبديل"),
    deliveryPaused: z.boolean(),
    /** Uploaded like an offer image; null removes it. */
    logoUrl: z.url().max(500).nullable(),
    acceptedPayments: acceptedPaymentsSchema,
  })
  .partial()
  .refine((input) => Object.keys(input).length > 0, "ما في شي يتغيّر");

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "الوقت لازم يكون متل 09:30");

/**
 * The whole week at once. Closing at or before the opening time means the next
 * day: 11:00 to 02:00 closes after midnight, 00:00 to 00:00 never closes.
 */
export const hoursSchema = z.object({
  days: z
    .array(
      z.object({
        /** 0 = Sunday ... 6 = Saturday */
        weekday: z.int().min(0).max(6),
        opensAt: timeSchema,
        closesAt: timeSchema,
        isClosed: z.boolean(),
      }),
    )
    .length(7, "لازم تحدّد الأيام السبعة")
    .refine((days) => new Set(days.map(({ weekday }) => weekday)).size === 7, "في يوم مكرر")
    .refine((days) => days.some(({ isClosed }) => !isClosed), "لازم يكون في يوم دوام على الأقل"),
});

export const deliverySchema = z.discriminatedUnion("deliveryMode", [
  z.object({ deliveryMode: z.literal("ALL_DAMASCUS"), flatDeliveryFee: moneySchema }),
  z.object({
    deliveryMode: z.literal("ZONES"),
    zones: z
      .array(z.object({ areaId: idSchema, fee: moneySchema }))
      .min(1, "اختار منطقة وحدة على الأقل")
      .max(200)
      .refine(
        (zones) => new Set(zones.map(({ areaId }) => areaId)).size === zones.length,
        "في منطقة مكررة",
      ),
  }),
  z.object({ deliveryMode: z.literal("PICKUP_ONLY") }),
]);

/** The switch on the dashboard. Closing lasts until the next day's shift starts. */
export const openStateSchema = z.object({ open: z.boolean() });

export const LOYALTY_EVERY_N = { min: 2, max: 10 } as const;
export const LOYALTY_REWARD_TYPES = ["PERCENT", "FREE_DELIVERY"] as const;

/**
 * The whole program at once. A percent is only needed while a PERCENT program
 * is active, so the owner can switch it off with the field empty. maxDiscount
 * null = no cap. Changes apply to the next orders only.
 */
export const loyaltySchema = z
  .object({
    active: z.boolean(),
    everyN: z
      .int("اختار عدد الطلبات")
      .min(LOYALTY_EVERY_N.min, `أقل شي كل ${LOYALTY_EVERY_N.min} طلبات`)
      .max(LOYALTY_EVERY_N.max, `أكتر شي كل ${LOYALTY_EVERY_N.max} طلبات`),
    rewardType: z.enum(LOYALTY_REWARD_TYPES, "اختار نوع المكافأة"),
    percent: z
      .int("النسبة لازم تكون رقم")
      .min(1, "النسبة لازم تكون 1% على الأقل")
      .max(99, "النسبة لازم تكون أقل من 100%")
      .nullable()
      .default(null),
    maxDiscount: moneySchema.min(1, "أعلى خصم لازم يكون أكتر من صفر").nullable().default(null),
  })
  .superRefine((input, context) => {
    if (input.active && input.rewardType === "PERCENT" && input.percent === null) {
      context.addIssue({ code: "custom", path: ["percent"], message: "اكتب نسبة الخصم" });
    }
  })
  // A free delivery has neither, so nothing stale is kept for it.
  .transform((input) =>
    input.rewardType === "FREE_DELIVERY" ? { ...input, percent: null, maxDiscount: null } : input,
  );

export type CreateStoreInput = z.input<typeof createStoreSchema>;
export type LoyaltyInput = z.input<typeof loyaltySchema>;
/** What GET and PUT /store/loyalty answer with (GET: or null). */
export type LoyaltySettings = z.output<typeof loyaltySchema>;
export type UpdateStoreInput = z.input<typeof updateStoreSchema>;
export type HoursInput = z.input<typeof hoursSchema>;
export type DeliveryInput = z.input<typeof deliverySchema>;
