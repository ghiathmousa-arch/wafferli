import { createHash } from "node:crypto";
import { changePrices, type OfferPrices } from "@wafferli/core";
import { getPrisma } from "@wafferli/db";
import { moneySchema, type bulkPriceSchema } from "@wafferli/shared";
import type { z } from "zod";
import { ApiError, invalidField } from "@/server/http/api-error";

/** null: too small or too large a price for this change, so the offer is left alone. */
function nextPrices(prices: OfferPrices, percent: number): OfferPrices | null {
  const next = changePrices(prices, percent);
  const highest = Math.max(next?.priceBefore ?? 0, next?.priceAfter ?? 0);
  return moneySchema.safeParse(highest).success ? next : null;
}

/** Extra prices of options stay as they are. */
export function changePricesInBulk(
  brandId: string,
  { percent, offerIds, version }: z.output<typeof bulkPriceSchema>,
) {
  return getPrisma().$transaction(async (tx) => {
    // Locked, so that two requests with the same preview cannot both apply it.
    await tx.$queryRaw`SELECT 1 FROM "Brand" WHERE "id" = ${brandId} FOR UPDATE`;
    const rows = await tx.offer.findMany({
      where: { brandId, deletedAt: null, ...(offerIds ? { id: { in: offerIds } } : {}) },
      orderBy: { id: "asc" },
      select: { id: true, title: true, priceBefore: true, priceAfter: true },
    });
    if (offerIds && rows.length !== new Set(offerIds).size) {
      throw invalidField("offerIds", "في عرض مو من محلك");
    }

    const offers = rows.map((row) => ({ ...row, next: nextPrices(row, percent) }));
    const current = createHash("sha256")
      .update(JSON.stringify([percent, offers]))
      .digest("base64url");
    const changes = offers.flatMap(({ id, next }) => (next ? [{ id, ...next }] : []));
    if (version === undefined) return { applied: false, version: current, offers };
    if (version !== current) throw new ApiError("CONFLICT");

    // One statement for all rows. A price change is an edit, so it needs a review too.
    await tx.$executeRaw`
      UPDATE "Offer" AS o
      SET "priceBefore" = n."priceBefore", "priceAfter" = n."priceAfter",
          "reviewStatus" = 'PENDING', "reviewReason" = NULL, "reviewNote" = NULL,
          "updatedAt" = ${new Date()}
      FROM jsonb_to_recordset(${JSON.stringify(changes)}::jsonb)
        AS n("id" text, "priceBefore" int, "priceAfter" int)
      WHERE o."id" = n."id" AND o."brandId" = ${brandId}`;
    return { applied: true, version: current, offers };
  });
}
