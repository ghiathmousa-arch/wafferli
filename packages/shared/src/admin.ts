import { z } from "zod";
import { lineSchema, noteSchema } from "./fields";
import { pageSchema } from "./paging";
import { OFFER_REJECT_REASONS, type OfferRejectReasonCode } from "./reasons";

// ── Categories and areas: same fields, same rules ──

const listEntry = {
  name: lineSchema(2, 40, "اكتب الاسم"),
  sortOrder: z.int().min(0).max(10_000),
  /** Inactive entries stay on old rows but can no longer be chosen. */
  active: z.boolean(),
};

/** Without sortOrder it goes to the end of the list. */
export const createListEntrySchema = z.object({
  name: listEntry.name,
  sortOrder: listEntry.sortOrder.optional(),
  active: listEntry.active.optional(),
});
export const updateListEntrySchema = z
  .object(listEntry)
  .partial()
  .refine((input) => Object.keys(input).length > 0, "ما في شي يتغيّر");

export interface ListEntry {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
}

// ── Invites ──

export const INVITE_DAYS = 7;
export const createInviteSchema = z.object({ note: lineSchema(1, 100).optional() });

export type InviteStatus = "ACTIVE" | "USED" | "EXPIRED" | "REVOKED";

export interface AdminInvite {
  id: string;
  status: InviteStatus;
  note: string | null;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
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
