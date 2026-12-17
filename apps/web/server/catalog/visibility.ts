import { VISIBLE_BRAND_STATUSES } from "@wafferli/core";
import { Prisma } from "@wafferli/db";

/** isStoreVisible in packages/core, as a Prisma filter. */
export const visibleBrandWhere = {
  deletedAt: null,
  status: { in: [...VISIBLE_BRAND_STATUSES] },
} satisfies Prisma.BrandWhereInput;

/**
 * isOfferVisible in packages/core, as a Prisma filter. A test checks that the
 * two agree on every combination.
 */
export const visibleOfferWhere = (now: Date) =>
  ({
    deletedAt: null,
    hidden: false,
    reviewStatus: "APPROVED",
    startsAt: { lte: now },
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    brand: visibleBrandWhere,
  }) satisfies Prisma.OfferWhereInput;

/** The same rule for raw SQL, with the offer as `o` and its brand as `b`. */
export const visibleOfferSql = (now: Date) => Prisma.sql`
  o."deletedAt" IS NULL AND o."hidden" = false AND o."reviewStatus" = 'APPROVED'
  AND o."startsAt" <= ${now} AND (o."endsAt" IS NULL OR o."endsAt" > ${now})
  AND b."deletedAt" IS NULL
  AND b."status"::text IN (${Prisma.join([...VISIBLE_BRAND_STATUSES])})`;
