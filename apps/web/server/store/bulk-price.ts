import { createHash } from "node:crypto";
import { changePrices, type OfferPrices } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import { moneySchema, type bulkPriceSchema } from "@wafferli/shared";
import type { z } from "zod";
import { writeAudit } from "@/server/admin/audit";
import { ApiError, invalidField } from "@/server/http/api-error";
import type { CurrentStore } from "./current-store";
import { readPending } from "./pending-edit";

/** null: too small or too large a price for this change, so the offer is left alone. */
function nextPrices(prices: OfferPrices, percent: number): OfferPrices | null {
  const next = changePrices(prices, percent);
  const highest = Math.max(next?.priceBefore ?? 0, next?.priceAfter ?? 0);
  return moneySchema.safeParse(highest).success ? next : null;
}

/**
 * Applies at once, without a review: both prices move by the same percentage, so
 * the discount stays what the admin approved. An edit that waits for review
 * moves along, or approving it would bring the old price back. Extra prices of
 * options stay as they are.
 */
export function changePricesInBulk(
  { auth, brand: { id: brandId } }: Pick<CurrentStore, "auth" | "brand">,
  { percent, offerIds, version }: z.output<typeof bulkPriceSchema>,
) {
  return getPrisma().$transaction(async (tx) => {
    // Locked, so that two requests with the same preview cannot both apply it.
    await tx.$queryRaw`SELECT 1 FROM "Brand" WHERE "id" = ${brandId} FOR UPDATE`;
    const rows = await tx.offer.findMany({
      where: { brandId, deletedAt: null, ...(offerIds ? { id: { in: offerIds } } : {}) },
      orderBy: { id: "asc" },
      select: { id: true, title: true, priceBefore: true, priceAfter: true, pendingChanges: true },
    });
    if (offerIds && rows.length !== new Set(offerIds).size) {
      throw invalidField("offerIds", "في عرض مو من محلك");
    }

    const offers = rows.map(({ id, title, priceBefore, priceAfter }) => ({
      id,
      title,
      priceBefore,
      priceAfter,
      next: nextPrices({ priceBefore, priceAfter }, percent),
    }));
    const current = createHash("sha256")
      .update(JSON.stringify([percent, offers]))
      .digest("base64url");
    const changes = rows.flatMap((row, index) => {
      const next = offers[index]?.next;
      if (!next) return [];
      const { priceAfter, priceBefore = null } = readPending(row.pendingChanges) ?? {};
      const pending =
        priceAfter === undefined ? null : nextPrices({ priceBefore, priceAfter }, percent);
      return [{ id: row.id, ...next, pending }];
    });
    if (version === undefined) return { applied: false, version: current, offers };
    if (version !== current) throw new ApiError("CONFLICT");

    // One statement for all rows.
    await tx.$executeRaw`
      UPDATE "Offer" AS o
      SET "priceBefore" = n."priceBefore", "priceAfter" = n."priceAfter",
          "pendingChanges" = CASE
            WHEN jsonb_typeof(n."pending") = 'object' THEN o."pendingChanges" || n."pending"
            ELSE o."pendingChanges" END,
          "updatedAt" = ${new Date()}
      FROM jsonb_to_recordset(${JSON.stringify(changes)}::jsonb)
        AS n("id" text, "priceBefore" int, "priceAfter" int, "pending" jsonb)
      WHERE o."id" = n."id" AND o."brandId" = ${brandId}`;
    await writeAudit(tx, {
      adminId: auth.userId,
      action: "offer.bulk_price",
      targetType: "Brand",
      targetId: brandId,
      meta: {
        percent,
        offers: offers.flatMap(({ id, priceBefore, priceAfter, next }): Prisma.InputJsonObject[] =>
          next
            ? [{ id, from: [priceBefore, priceAfter], to: [next.priceBefore, next.priceAfter] }]
            : [],
        ),
      },
    });
    return { applied: true, version: current, offers };
  });
}
