import { z } from "zod";
import { idSchema, lineSchema, noteSchema, phoneSchema } from "./fields";
import { pageSchema } from "./paging";
import { OFFER_REJECT_REASONS, type OfferRejectReasonCode } from "./reasons";

// ── Categories and areas: the same rules, and one field of its own for each ──

const listEntry = {
  name: lineSchema(2, 40, "اكتب الاسم"),
  sortOrder: z.int().min(0).max(10_000),
  /** Inactive entries stay on old rows but can no longer be chosen. */
  active: z.boolean(),
};

/** The icons an admin can give a category. Both apps draw them by name. */
export const CATEGORY_ICONS = [
  "bag",
  "heart",
  "store",
  "tag",
  "truck",
  "star",
  "cash",
  "image",
  "home",
  "cog",
  "file",
  "clock",
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

const categoryFields = { ...listEntry, icon: z.enum(CATEGORY_ICONS, "اختار أيقونة") };
const areaFields = {
  ...listEntry,
  /** Other names that people search the area by. */
  aliases: z.array(lineSchema(2, 40)).max(20, "الأسماء كتيرة"),
};

const changes = <T extends z.ZodRawShape>(fields: T) =>
  z
    .object(fields)
    .partial()
    .refine((input) => Object.keys(input).length > 0, "ما في شي يتغيّر");

/** Without sortOrder it goes to the end of the list. */
export const createCategorySchema = z.object(categoryFields).partial().required({ name: true });
export const updateCategorySchema = changes(categoryFields);
export const createAreaSchema = z.object(areaFields).partial().required({ name: true });
export const updateAreaSchema = changes(areaFields);

/** Every id of the list, in its new order. */
export const reorderSchema = z.object({ ids: z.array(idSchema).min(1).max(500) });

export interface ListEntry {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
}
export interface Category extends ListEntry {
  icon: CategoryIcon;
}
export interface Area extends ListEntry {
  aliases: string[];
}
/** What the admin sees on top of it. */
export interface AdminCategory extends Category {
  stores: number;
}
export interface AdminArea extends Area {
  /** Stores that are there, and stores that deliver there. */
  stores: number;
  deliveringStores: number;
  customers: number;
}

// ── Invites ──

/** How long a link can work, in hours. */
export const INVITE_HOURS = [24, 48, 168] as const;
export const createInviteSchema = z.object({
  storeName: lineSchema(2, 60, "اكتب اسم المحل"),
  phone: phoneSchema,
  hours: z.literal(INVITE_HOURS).default(48),
  note: lineSchema(1, 100).optional(),
});
export type CreateInviteInput = z.input<typeof createInviteSchema>;

export const INVITE_STATUSES = ["ACTIVE", "USED", "EXPIRED", "REVOKED"] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];
export const adminInvitesQuerySchema = pageSchema.extend({
  status: z.enum(INVITE_STATUSES).optional(),
});

export interface AdminInvite {
  id: string;
  status: InviteStatus;
  storeName: string | null;
  phone: string | null;
  note: string | null;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  usedBy: { id: string; firstName: string; phone: string } | null;
}

/** `token` is shown this once; only its hash is stored. */
export interface CreatedInvite {
  id: string;
  token: string;
  expiresAt: string;
}

// ── Store applications ──

export const BRAND_STATUSES = [
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "CLOSED",
  "UNDER_REVIEW",
] as const;

export const adminStoresQuerySchema = pageSchema.extend({
  status: z.enum(BRAND_STATUSES).optional(),
  categoryId: idSchema.optional(),
  /** Part of the store's name, or of a phone number. */
  q: z.string().trim().max(60).optional(),
  /** "true": applications waiting for a decision, oldest first. */
  waiting: z.stringbool().default(false),
});

export const reviewStoreSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("APPROVE") }),
  z.object({
    decision: z.enum(["REQUEST_CHANGES", "REJECT"]),
    note: noteSchema.min(1, "اكتب للمحل شو المطلوب"),
  }),
]);
/** Offers of a trusted store are published without review. */
export const updateAdminStoreSchema = z.object({ trusted: z.boolean() });

export type ReviewStoreInput = z.input<typeof reviewStoreSchema>;

// ── Offer review ──

/** "new": never published. "edit": a change to an offer that is live now. */
export const offerReviewQuerySchema = pageSchema.extend({
  type: z.enum(["new", "edit"]).optional(),
});

/**
 * `updatedAt` is the version the admin looked at. If the store changed the offer
 * since, the decision is refused instead of publishing something unseen.
 */
const seenVersion = { updatedAt: z.iso.datetime() };

export const reviewOfferSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("APPROVE"), ...seenVersion }),
  z
    .object({
      decision: z.literal("REJECT"),
      reason: z.enum(
        Object.keys(OFFER_REJECT_REASONS) as [OfferRejectReasonCode, ...OfferRejectReasonCode[]],
        "لازم تختار السبب",
      ),
      note: noteSchema.optional(),
      ...seenVersion,
    })
    .refine(({ reason, note }) => reason !== "OTHER" || Boolean(note), {
      path: ["note"],
      message: "اكتب السبب",
    }),
]);
export type ReviewOfferInput = z.input<typeof reviewOfferSchema>;

// ── What waits for an admin, and the numbers on the tabs ──

export interface AdminSummary {
  applications: {
    count: number;
    /** The two that wait longest. */
    first: {
      id: string;
      name: string;
      category: string;
      area: string | null;
      submittedAt: string;
    }[];
  };
  offers: { new: number; edits: number; stores: number; oldest: string | null };
  stores: Record<(typeof BRAND_STATUSES)[number], number>;
  invites: Record<InviteStatus, number>;
}
