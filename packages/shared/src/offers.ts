import { z } from "zod";
import { idSchema, lineSchema, moneySchema, textSchema } from "./fields";
import { pageSchema } from "./paging";

export const OFFER_KINDS = ["DISCOUNT", "FIXED"] as const;

const dateSchema = z.iso.datetime({ offset: true }).transform((text) => new Date(text));

const offerFields = {
  title: lineSchema(3, 80, "اكتب اسم العرض"),
  description: textSchema(1, 1000).nullable(),
  /**
   * The address Cloudinary returned for an upload signed by POST /store/uploads/sign.
   * Required: an edit may replace it, but never remove it.
   */
  imageUrl: z.url("ضيف صورة للعرض").max(500),
  kind: z.enum(OFFER_KINDS),
  /** Only for DISCOUNT; null for FIXED. */
  priceBefore: moneySchema.nullable(),
  priceAfter: moneySchema,
  startsAt: dateSchema,
  /** null = no end date */
  endsAt: dateSchema.nullable(),
  /** In display order. */
  optionGroupIds: z
    .array(idSchema)
    .max(10)
    .refine((ids) => new Set(ids).size === ids.length, "في مجموعة مكررة"),
  /** Hides it from customers without deleting it. Needs no review. */
  hidden: z.boolean(),
};

/** How prices and dates must fit together is checked by checkOfferContent in packages/core. */
export const createOfferSchema = z.object({
  title: offerFields.title,
  kind: offerFields.kind,
  priceAfter: offerFields.priceAfter,
  imageUrl: offerFields.imageUrl,
  description: offerFields.description.default(null),
  priceBefore: offerFields.priceBefore.default(null),
  startsAt: offerFields.startsAt.optional(),
  endsAt: offerFields.endsAt.default(null),
  optionGroupIds: offerFields.optionGroupIds.default([]),
  hidden: offerFields.hidden.default(false),
});

export const updateOfferSchema = z
  .object(offerFields)
  .partial()
  .refine((input) => Object.keys(input).length > 0, "ما في شي يتغيّر");

/** Must match OFFER_STATES in packages/core; checked by a test in packages/db. */
export const OFFER_STATE_FILTERS = [
  "PENDING",
  "REJECTED",
  "HIDDEN",
  "EXPIRED",
  "SOLD_OUT",
  "SCHEDULED",
  "LIVE",
] as const;

export const storeOffersQuerySchema = pageSchema.extend({
  state: z.enum(OFFER_STATE_FILTERS).optional(),
});

export const soldOutSchema = z.object({ soldOut: z.boolean() });

/**
 * Without `version` the answer is a preview and nothing changes. Send the
 * preview's `version` back to apply it: a second click, or a price that changed
 * meanwhile, is then refused instead of being added on top.
 */
export const bulkPriceSchema = z.object({
  percent: z
    .int("النسبة لازم تكون رقم بلا فواصل")
    .min(-90, "أكتر تخفيض 90%")
    .max(200, "أكتر زيادة 200%")
    .refine((percent) => percent !== 0, "اكتب النسبة"),
  /** Left out = every offer of the store. */
  offerIds: z.array(idSchema).min(1, "اختار عرض واحد على الأقل").max(500).optional(),
  version: z.string().max(100).optional(),
});

const optionValueSchema = z.object({
  /** Keep the id of a value that already exists; leave it out for a new one. */
  id: idSchema.optional(),
  name: lineSchema(1, 40, "اكتب اسم الخيار"),
  extraPrice: moneySchema.default(0),
});

/** The whole group at once, also when editing: values that are left out are removed. */
export const optionGroupSchema = z.object({
  name: lineSchema(1, 40, "اكتب اسم المجموعة"),
  required: z.boolean(),
  minSelect: z.int().min(0).max(20),
  maxSelect: z.int().min(1).max(20),
  values: z
    .array(optionValueSchema)
    .min(1, "ضيف خيار واحد على الأقل")
    .max(30)
    .refine(
      (values) => new Set(values.map(({ name }) => name)).size === values.length,
      "في خيارين بنفس الاسم",
    ),
});

// ── Images ──

export const IMAGE_FORMATS = ["jpg", "png", "webp"] as const;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Send `fields` and then `file` as multipart/form-data to `uploadUrl`. Good for
 * one image. The `secure_url` in Cloudinary's answer becomes the imageUrl.
 */
export interface SignedUpload {
  uploadUrl: string;
  fields: Record<string, string>;
  /** Compress in the browser first; see "الصور" in docs/TECH-PLAN.md. */
  maxBytes: number;
}

export type BulkPriceInput = z.input<typeof bulkPriceSchema>;
export type CreateOfferInput = z.input<typeof createOfferSchema>;
export type UpdateOfferInput = z.input<typeof updateOfferSchema>;
export type OptionGroupInput = z.input<typeof optionGroupSchema>;
