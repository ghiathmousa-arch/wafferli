import { offerChanges, type OfferContent } from "@wafferli/core";
import { Prisma } from "@wafferli/db";

/**
 * An edit of a published offer waits in Offer.pendingChanges while the published
 * version stays live. It holds only the fields that change (see offerChanges in
 * core), so it can be applied on top of whatever the offer looks like by then.
 */

export const contentSelect = {
  id: true,
  title: true,
  description: true,
  imageUrl: true,
  kind: true,
  priceBefore: true,
  priceAfter: true,
  startsAt: true,
  endsAt: true,
  reviewStatus: true,
  pendingChanges: true,
  optionGroups: { orderBy: { sortOrder: "asc" }, select: { groupId: true } },
} satisfies Prisma.OfferSelect;
type ContentRow = Prisma.OfferGetPayload<{ select: typeof contentSelect }>;

/** The content that is stored in the columns: live if the offer is published. */
export const contentOf = (row: ContentRow): OfferContent => ({
  title: row.title,
  description: row.description,
  imageUrl: row.imageUrl,
  kind: row.kind,
  priceBefore: row.priceBefore,
  priceAfter: row.priceAfter,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  optionGroupIds: row.optionGroups.map(({ groupId }) => groupId),
});

/** Only pendingData writes this column, so its shape is known; dates come back as text. */
export function readPending(value: Prisma.JsonValue): Partial<OfferContent> | null {
  if (value === null) return null;
  const { startsAt, endsAt, ...rest } = value as unknown as Omit<
    Partial<OfferContent>,
    "startsAt" | "endsAt"
  > & { startsAt?: string; endsAt?: string | null };
  return {
    ...rest,
    ...(startsAt === undefined ? {} : { startsAt: new Date(startsAt) }),
    ...(endsAt === undefined ? {} : { endsAt: endsAt === null ? null : new Date(endsAt) }),
  };
}

/** The offer as it will be once its pending edit is approved. */
export const proposedContent = (row: ContentRow): OfferContent => ({
  ...contentOf(row),
  ...readPending(row.pendingChanges),
});

/** The columns that make `proposed` wait for an admin. Equal to the live version = nothing waits. */
export function pendingData(live: OfferContent, proposed: OfferContent) {
  const changes = offerChanges(live, proposed);
  return {
    // Through JSON, because that is how the dates are stored.
    pendingChanges: changes
      ? (JSON.parse(JSON.stringify(changes)) as Prisma.InputJsonObject)
      : Prisma.DbNull,
    pendingAt: changes ? new Date() : null,
    // Left over from an earlier edit that was refused.
    reviewReason: null,
    reviewNote: null,
  } satisfies Prisma.OfferUpdateInput;
}

export const NO_PENDING_EDIT = {
  pendingChanges: Prisma.DbNull,
  pendingAt: null,
} satisfies Prisma.OfferUpdateInput;

/** Offers whose pending edit (not the live version) shows this group. */
export const whereUsesGroup = (brandId: string, groupId: string) =>
  ({
    brandId,
    deletedAt: null,
    pendingChanges: { path: ["optionGroupIds"], array_contains: [groupId] },
  }) satisfies Prisma.OfferWhereInput;

export async function replaceOptionGroups(
  tx: Prisma.TransactionClient,
  offerId: string,
  groupIds: readonly string[],
): Promise<void> {
  await tx.offerOptionGroup.deleteMany({ where: { offerId } });
  await tx.offerOptionGroup.createMany({
    data: groupIds.map((groupId, sortOrder) => ({ offerId, groupId, sortOrder })),
  });
}
