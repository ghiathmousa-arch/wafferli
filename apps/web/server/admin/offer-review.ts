import { normalizeArabic } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import type { offerReviewQuerySchema, reviewOfferSchema } from "@wafferli/shared";
import type { z } from "zod";
import { foundOrThrow } from "@/server/auth/ownership";
import { ApiError } from "@/server/http/api-error";
import { keysetPage } from "@/server/http/paging";
import { groupSelect } from "@/server/store/option-groups";
import { NO_PENDING_EDIT, readPending, replaceOptionGroups } from "@/server/store/pending-edit";
import { writeAudit } from "./audit";

const WAITING = {
  new: { reviewStatus: "PENDING" },
  edit: { reviewStatus: "APPROVED", pendingAt: { not: null } },
} as const satisfies Record<string, Prisma.OfferWhereInput>;

/** Offers an admin still has to decide on. */
export const whereWaiting = (type?: "new" | "edit"): Prisma.OfferWhereInput => ({
  deletedAt: null,
  brand: { deletedAt: null },
  ...(type ? WAITING[type] : { OR: [WAITING.new, WAITING.edit] }),
});

/**
 * Everything an admin needs to decide, the offer that waits longest first. The
 * fields are what would be published; for an edit, `current` is what customers
 * see now.
 */
export async function listOffersToReview(query: z.output<typeof offerReviewQuerySchema>) {
  const page = keysetPage("updatedAt", "asc", query);
  const prisma = getPrisma();
  const rows = await prisma.offer.findMany({
    where: { AND: [whereWaiting(query.type), page.where] },
    ...page.args,
    select: {
      id: true,
      title: true,
      description: true,
      imageUrl: true,
      kind: true,
      priceBefore: true,
      priceAfter: true,
      currency: true,
      startsAt: true,
      endsAt: true,
      hidden: true,
      pendingChanges: true,
      pendingAt: true,
      createdAt: true,
      updatedAt: true,
      brand: {
        select: {
          id: true,
          name: true,
          status: true,
          trusted: true,
          category: { select: { name: true } },
          branches: {
            where: { deletedAt: null },
            take: 1,
            select: { area: { select: { name: true } } },
          },
        },
      },
      optionGroups: { orderBy: { sortOrder: "asc" }, select: { group: { select: groupSelect } } },
    },
  });
  const { items, meta } = page.split(rows);
  const edits = new Map(items.map((row) => [row.id, readPending(row.pendingChanges)]));
  const newGroups = await prisma.optionGroup.findMany({
    where: { id: { in: [...edits.values()].flatMap((edit) => edit?.optionGroupIds ?? []) } },
    select: groupSelect,
  });

  const offers = items.map((row) => {
    const { optionGroups, pendingChanges, pendingAt, brand, ...offer } = row;
    const { branches, ...store } = brand;
    const live = { ...offer, optionGroups: optionGroups.map(({ group }) => group) };
    const { optionGroupIds, ...edit } = edits.get(row.id) ?? {};
    return {
      ...live,
      ...edit,
      optionGroups: optionGroupIds
        ? optionGroupIds.flatMap((id) => newGroups.find((group) => group.id === id) ?? [])
        : live.optionGroups,
      brand: { ...store, area: branches[0]?.area.name ?? null },
      waitingSince: pendingAt ?? offer.updatedAt,
      current: pendingChanges ? live : null,
    };
  });
  return { offers, meta };
}

export async function reviewOffer(
  adminId: string,
  id: string,
  input: z.output<typeof reviewOfferSchema>,
): Promise<void> {
  const approved = input.decision === "APPROVE";
  const reviewReason = approved ? null : input.reason;
  const reviewNote = approved ? null : (input.note ?? null);
  await getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Offer" WHERE "id" = ${id} FOR UPDATE`;
    const offer = foundOrThrow(
      await tx.offer.findFirst({
        where: { id, deletedAt: null },
        select: { updatedAt: true, reviewStatus: true, pendingChanges: true },
      }),
    );
    const edit = readPending(offer.pendingChanges);
    const isWaiting = offer.reviewStatus === "PENDING" || edit !== null;
    // The version the admin saw; the store may have edited it meanwhile.
    const isSeenVersion = offer.updatedAt.getTime() === Date.parse(input.updatedAt);
    if (!isWaiting || !isSeenVersion) throw new ApiError("CONFLICT");

    let data: Prisma.OfferUpdateInput;
    if (edit) {
      // Refused: the live version stays, and the reason tells the store why.
      const { optionGroupIds, ...fields } = approved ? edit : {};
      if (optionGroupIds) await replaceOptionGroups(tx, id, optionGroupIds);
      const titleNormalized = fields.title && normalizeArabic(fields.title);
      data = { ...fields, titleNormalized, ...NO_PENDING_EDIT };
    } else {
      data = { reviewStatus: approved ? "APPROVED" : "REJECTED" };
    }
    await tx.offer.update({ where: { id }, data: { ...data, reviewReason, reviewNote } });

    const action = approved ? "offer.approve" : "offer.reject";
    const meta = {
      ...(edit ? { changes: offer.pendingChanges as Prisma.InputJsonObject } : {}),
      ...(approved ? {} : { reason: reviewReason, note: reviewNote }),
    };
    await writeAudit(tx, {
      adminId,
      action: edit ? `${action}_edit` : action,
      targetType: "Offer",
      targetId: id,
      ...(Object.keys(meta).length > 0 ? { meta } : {}),
    });
  });
}
