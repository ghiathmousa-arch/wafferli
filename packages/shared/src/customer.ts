import { z } from "zod";
import { firstNameSchema, idSchema, lineSchema, phoneSchema } from "./fields";

export const updateProfileSchema = z.object({ firstName: firstNameSchema });

/** A customer keeps at most this many addresses. */
export const MAX_ADDRESSES = 10;

const addressFields = {
  /** "البيت", "الشغل"... */
  label: lineSchema(1, 30, "اكتب اسم للعنوان").nullable(),
  areaId: idSchema,
  details: lineSchema(5, 200, "اكتب الشارع والبناء والطابق"),
  landmark: lineSchema(2, 100, "اكتب أقرب معلم").nullable(),
  contactPhone: phoneSchema.nullable(),
  /** Kept for later; nothing reads them yet. */
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
};

export const createAddressSchema = z.object({
  ...addressFields,
  label: addressFields.label.default(null),
  landmark: addressFields.landmark.default(null),
  contactPhone: addressFields.contactPhone.default(null),
  lat: addressFields.lat.default(null),
  lng: addressFields.lng.default(null),
});

export const updateAddressSchema = z
  .object(addressFields)
  .partial()
  .refine((input) => Object.keys(input).length > 0, "ما في شي يتغيّر");

/** Order notifications are not here: they cannot be turned off. */
export const notificationPrefsSchema = z
  .object({
    /** "عروض المحلات يلي بتابعها" */
    followedStores: z.boolean(),
    /** "عرض اليوم" */
    dailyDeal: z.boolean(),
    /** "العروض القوية" */
    strongOffers: z.boolean(),
  })
  .partial()
  .refine((input) => Object.keys(input).length > 0, "ما في شي يتغيّر");

export type UpdateProfileInput = z.input<typeof updateProfileSchema>;
export type CreateAddressInput = z.input<typeof createAddressSchema>;
export type UpdateAddressInput = z.input<typeof updateAddressSchema>;
export type NotificationPrefsInput = z.input<typeof notificationPrefsSchema>;

export interface AddressView {
  id: string;
  label: string | null;
  area: { id: string; name: string };
  details: string;
  landmark: string | null;
  contactPhone: string | null;
  lat: number | null;
  lng: number | null;
}

export interface ProfileView {
  id: string;
  firstName: string;
  phone: string;
  /** "المحلات يلي بتابعها · 3 محلات" */
  followCount: number;
  addressCount: number;
}

export interface NotificationPrefsView {
  followedStores: boolean;
  dailyDeal: boolean;
  strongOffers: boolean;
  /** Always true: "ما فيك توقفها". */
  orders: true;
  /** "ما منبعتلك أكتر من 3 إشعارات عروض باليوم." */
  dailyMarketingLimit: number;
}

// ── Telemetry ──

/** What the app may report. ORDER events are written by the server itself. */
export const APP_EVENT_TYPES = ["VIEW", "CLICK", "ADD_TO_CART"] as const;

/** POST /telemetry/events: what the app gathered, sent every 30 seconds. */
export const telemetryEventsSchema = z.object({
  events: z
    .array(z.object({ type: z.enum(APP_EVENT_TYPES), offerId: idSchema }))
    .min(1)
    .max(100),
});

export type TelemetryEventsInput = z.input<typeof telemetryEventsSchema>;
