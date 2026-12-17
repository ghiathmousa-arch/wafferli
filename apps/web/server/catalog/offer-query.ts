import { getPrisma, Prisma } from "@wafferli/db";
import { z } from "zod";
import { ApiError } from "@/server/http/api-error";
import { visibleOfferSql } from "./visibility";

export type OfferSort = "ending" | "discount" | "new" | "relevance" | "price_low" | "price_high";

export interface OfferFilters {
  now: Date;
  categoryId?: string | undefined;
  brandId?: string | undefined;
  /** Only offers that end before this instant ("بيخلصوا اليوم"). */
  endsBefore?: Date | undefined;
  /** Only DISCOUNT offers with at least this percentage. */
  minDiscount?: number | undefined;
  /** On priceAfter. */
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  /** The store delivers now; to this area when one is given. */
  delivery?: { areaId: string | undefined } | undefined;
  /** Already normalized with normalizeArabic. */
  search?: string | undefined;
}

/** discountPercent in packages/core, in SQL: integer, rounded down. */
const DISCOUNT = Prisma.sql`(CASE
  WHEN o."kind" = 'DISCOUNT' AND o."priceBefore" > o."priceAfter" AND o."priceBefore" > 0
  THEN floor((o."priceBefore" - o."priceAfter") * 100.0 / o."priceBefore")
  ELSE 0 END)::bigint`;

/** Offers without an end date sort after every dated one. */
const ENDS = Prisma.sql`COALESCE(floor(extract(epoch FROM o."endsAt") * 1000), 9e15)::bigint`;
const STARTS = Prisma.sql`floor(extract(epoch FROM o."startsAt") * 1000)::bigint`;

/** A word that a LIKE pattern takes literally. */
const likeLiteral = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Sort keys, all ascending and numeric, so one row comparison continues a page.
 * Relevance: titles that start with the words, then titles that contain them,
 * then near spellings ("شاورمه" finds "شاورما"); inside each, the soonest end.
 */
function sortKeys(sort: OfferSort, search: string | undefined): Prisma.Sql[] {
  switch (sort) {
    case "ending":
      return [ENDS];
    case "discount":
      return [Prisma.sql`-${DISCOUNT}`, ENDS];
    case "new":
      return [Prisma.sql`-${STARTS}`];
    case "price_low":
      return [Prisma.sql`o."priceAfter"::bigint`, ENDS];
    case "price_high":
      return [Prisma.sql`-o."priceAfter"::bigint`, ENDS];
    case "relevance": {
      if (search === undefined) return [ENDS];
      const literal = likeLiteral(search);
      return [
        Prisma.sql`(CASE WHEN o."titleNormalized" ILIKE ${`${literal}%`} THEN -2
          WHEN o."titleNormalized" ILIKE ${`%${literal}%`} THEN -1 ELSE 0 END)::bigint`,
        Prisma.sql`(-round(word_similarity(${search}, o."titleNormalized") * 1000))::bigint`,
        ENDS,
      ];
    }
  }
}

/** Below this, a near spelling is not offered as a result. */
const SIMILARITY = 0.45;

function whereSql(filters: OfferFilters): Prisma.Sql {
  const parts = [visibleOfferSql(filters.now)];
  if (filters.categoryId) parts.push(Prisma.sql`b."categoryId" = ${filters.categoryId}`);
  if (filters.brandId) parts.push(Prisma.sql`o."brandId" = ${filters.brandId}`);
  if (filters.endsBefore) {
    parts.push(Prisma.sql`o."endsAt" IS NOT NULL AND o."endsAt" <= ${filters.endsBefore}`);
  }
  if (filters.minDiscount !== undefined) {
    parts.push(Prisma.sql`${DISCOUNT} >= ${filters.minDiscount}`);
  }
  if (filters.minPrice !== undefined) parts.push(Prisma.sql`o."priceAfter" >= ${filters.minPrice}`);
  if (filters.maxPrice !== undefined) parts.push(Prisma.sql`o."priceAfter" <= ${filters.maxPrice}`);
  if (filters.delivery) {
    const area = filters.delivery.areaId;
    parts.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "Branch" br WHERE br."brandId" = b."id" AND br."deletedAt" IS NULL
        AND br."deliveryPaused" = false AND br."deliveryMode" <> 'PICKUP_ONLY'
        ${
          area
            ? Prisma.sql`AND (br."deliveryMode" = 'ALL_DAMASCUS' OR EXISTS (
                SELECT 1 FROM "BranchDeliveryZone" z
                WHERE z."branchId" = br."id" AND z."areaId" = ${area}))`
            : Prisma.empty
        })`);
  }
  if (filters.search !== undefined) {
    const literal = likeLiteral(filters.search);
    parts.push(Prisma.sql`(o."titleNormalized" ILIKE ${`%${literal}%`}
      OR word_similarity(${filters.search}, o."titleNormalized") >= ${SIMILARITY})`);
  }
  return Prisma.join(parts, " AND ");
}

const cursorSchema = z.object({
  k: z.array(z.number().int()).min(1).max(4),
  id: z.string().min(1).max(64),
});

function decodeCursor(cursor: string, keyCount: number): z.infer<typeof cursorSchema> {
  try {
    const value = cursorSchema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
    if (value.k.length !== keyCount) throw new Error("another sort");
    return value;
  } catch {
    throw new ApiError("VALIDATION_ERROR", { fields: { cursor: ["المؤشر غلط"] } });
  }
}

const encodeCursor = (k: number[], id: string) =>
  Buffer.from(JSON.stringify({ k, id })).toString("base64url");

/**
 * One page of visible offer ids. Keyset paging: nothing is skipped or repeated
 * when offers come and go between two pages.
 */
export async function findOfferIds(
  filters: OfferFilters,
  sort: OfferSort,
  page: { cursor?: string | undefined; limit: number },
): Promise<{ ids: string[]; nextCursor: string | null }> {
  const keys = sortKeys(sort, filters.search);
  const keyList = Prisma.join(keys.map((key, i) => Prisma.sql`${key} AS ${Prisma.raw(`k${i}`)}`));
  const keyRow = Prisma.join([...keys, Prisma.sql`o."id"`]);
  const after = page.cursor ? decodeCursor(page.cursor, keys.length) : null;
  const afterSql = after
    ? Prisma.sql`AND (${keyRow}) > (${Prisma.join([
        ...after.k.map((value) => Prisma.sql`${value}::bigint`),
        Prisma.sql`${after.id}`,
      ])})`
    : Prisma.empty;

  const rows = await getPrisma().$queryRaw<Record<string, unknown>[]>`
    SELECT o."id", ${keyList}
    FROM "Offer" o JOIN "Brand" b ON b."id" = o."brandId"
    WHERE ${whereSql(filters)} ${afterSql}
    ORDER BY ${keyRow}
    LIMIT ${page.limit + 1}`;

  const items = rows.slice(0, page.limit);
  const last = items.at(-1);
  return {
    ids: items.map((row) => String(row.id)),
    nextCursor:
      rows.length > page.limit && last
        ? encodeCursor(
            keys.map((_, i) => Number(last[`k${i}`])),
            String(last.id),
          )
        : null,
  };
}

export async function countOffers(filters: OfferFilters): Promise<number> {
  const [row] = await getPrisma().$queryRaw<{ count: bigint }[]>`
    SELECT count(*) AS count FROM "Offer" o JOIN "Brand" b ON b."id" = o."brandId"
    WHERE ${whereSql(filters)}`;
  return Number(row?.count ?? 0);
}

/** Live offers per store, for "4 عروض فعّالة". */
export async function countOffersByStore(
  brandIds: readonly string[],
  now: Date,
): Promise<Map<string, number>> {
  if (brandIds.length === 0) return new Map();
  const rows = await getPrisma().$queryRaw<{ brandId: string; count: bigint }[]>`
    SELECT o."brandId", count(*) AS count
    FROM "Offer" o JOIN "Brand" b ON b."id" = o."brandId"
    WHERE ${visibleOfferSql(now)} AND o."brandId" IN (${Prisma.join([...brandIds])})
    GROUP BY o."brandId"`;
  return new Map(rows.map((row) => [row.brandId, Number(row.count)]));
}
