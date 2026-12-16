import { getPrisma } from "@wafferli/db";
import type { PageQuery, reviewOfferSchema } from "@wafferli/shared";
import type { z } from "zod";
import { foundOrThrow } from "@/server/auth/ownership";
import { ApiError } from "@/server/http/api-error";
import { keysetPage } from "@/server/http/paging";
import { writeAudit } from "./audit";

/** Everything an admin needs to decide, the offer that waits longest first. */
export async function listOffersToReview(query: PageQuery) {
  const page = keysetPage("updatedAt", "asc", query);
  const pending = { reviewStatus: "PENDING", deletedAt: null, brand: { deletedAt: null } } as const;
  const rows = await getPrisma().offer.findMany({
    where: { AND: [pending, page.where] },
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
      createdAt: true,
      updatedAt: true,
      brand: {
        select: { id: true, name: true, status: true, category: { select: { name: true } } },
      },
      optionGroups: {
        orderBy: { sortOrder: "asc" },
        select: {
          group: {
            select: {
              name: true,
              required: true,
              minSelect: true,
              maxSelect: true,
              values: { orderBy: { sortOrder: "asc" }, select: { name: true, extraPrice: true } },
            },
          },
        },
      },
    },
  });
  const { items, meta } = page.split(rows);
  const offers = items.map(({ optionGroups, ...offer }) => ({
    ...offer,
    optionGroups: optionGroups.map(({ group }) => group),
  }));
  return { offers, meta };
}

export async function reviewOffer(
  adminId: string,
  id: string,
  input: z.output<typeof reviewOfferSchema>,
): Promise<void> {
  const approved = input.decision === "APPROVE";
  const reason = approved ? null : input.reason;
  const note = approved ? null : (input.note ?? null);
  await getPrisma().$transaction(async (tx) => {
    const { count } = await tx.offer.updateMany({
      where: {
        id,
        deletedAt: null,
        reviewStatus: "PENDING",
        // The version the admin saw; the store may have edited it meanwhile.
        updatedAt: new Date(input.updatedAt),
      },
      data: {
        reviewStatus: approved ? "APPROVED" : "REJECTED",
        reviewReason: reason,
        reviewNote: note,
      },
    });
    if (count === 0) {
      foundOrThrow(await tx.offer.findFirst({ where: { id, deletedAt: null } }));
      throw new ApiError("CONFLICT");
    }
    await writeAudit(tx, {
      adminId,
      action: approved ? "offer.approve" : "offer.reject",
      targetType: "Offer",
      targetId: id,
      ...(approved ? {} : { meta: { reason, note } }),
    });
  });
}
