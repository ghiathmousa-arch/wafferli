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

export type CreateStoreInput = z.input<typeof createStoreSchema>;
export type UpdateStoreInput = z.input<typeof updateStoreSchema>;
export type HoursInput = z.input<typeof hoursSchema>;
export type DeliveryInput = z.input<typeof deliverySchema>;
