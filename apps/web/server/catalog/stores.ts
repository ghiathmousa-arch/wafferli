import { normalizeArabic, VISIBLE_BRAND_STATUSES } from "@wafferli/core";
import { getPrisma, Prisma } from "@wafferli/db";
import type { StoreCard } from "@wafferli/shared";
import { z } from "zod";
import { ApiError } from "@/server/http/api-error";
import { toStoreCard } from "./cards";
import { countOffersByStore } from "./offer-query";
import { loadStoreContexts } from "./store-context";

/**
 * Stores are few (tens, a few hundred at most), and "مفتوح هلأ" depends on hours
 * that only core can read. So the candidates come from SQL, and the open state,
 * the order and the paging are done here. Past this many, the rest is ignored.
 */
export const MAX_STORE_CANDIDATES = 500;
const SIMILARITY = 0.45;

export interface StoreFilters {
  now: Date;
  /** Already normalized with normalizeArabic. */
  search?: string | undefined;
  categoryId?: string | undefined;
  openNow?: boolean | undefined;
  /** Delivers to this area now. */
  deliversTo?: string | undefined;
}

const likeLiteral = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

async function candidateIds(filters: StoreFilters): Promise<string[]> {
  const parts = [
    Prisma.sql`b."deletedAt" IS NULL`,
    Prisma.sql`b."status"::text IN (${Prisma.join([...VISIBLE_BRAND_STATUSES])})`,
    Prisma.sql`EXISTS (SELECT 1 FROM "Branch" br0 WHERE br0."brandId" = b."id" AND br0."deletedAt" IS NULL)`,
  ];
  if (filters.categoryId) parts.push(Prisma.sql`b."categoryId" = ${filters.categoryId}`);
  if (filters.search !== undefined) {
    parts.push(Prisma.sql`(b."nameNormalized" ILIKE ${`%${likeLiteral(filters.search)}%`}
      OR word_similarity(${filters.search}, b."nameNormalized") >= ${SIMILARITY})`);
  }
  if (filters.deliversTo) {
    parts.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "Branch" br WHERE br."brandId" = b."id" AND br."deletedAt" IS NULL
        AND br."deliveryPaused" = false
        AND (br."deliveryMode" = 'ALL_DAMASCUS' OR (br."deliveryMode" = 'ZONES' AND EXISTS (
          SELECT 1 FROM "BranchDeliveryZone" z
          WHERE z."branchId" = br."id" AND z."areaId" = ${filters.deliversTo}))))`);
  }
  const rows = await getPrisma().$queryRaw<{ id: string }[]>`
    SELECT b."id" FROM "Brand" b WHERE ${Prisma.join(parts, " AND ")}
    ORDER BY b."id" LIMIT ${MAX_STORE_CANDIDATES}`;
  return rows.map((row) => row.id);
}

type Key = [number, number, number, string, string];

const keyCompare = (a: Key, b: Key): number => {
  for (let i = 0; i < a.length; i++) {
    const x = a[i] as number | string;
    const y = b[i] as number | string;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
};

const cursorSchema = z.tuple([z.number(), z.number(), z.number(), z.string(), z.string()]);

function decodeCursor(cursor: string): Key {
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
  } catch {
    throw new ApiError("VALIDATION_ERROR", { fields: { cursor: ["المؤشر غلط"] } });
  }
}

export interface StorePage {
  items: StoreCard[];
  nextCursor: string | null;
  total: number;
}

/**
 * The stores tab and the stores tab of the search. Order: the best match to
 * the search first, then open stores, then the most live offers, then the name.
 * `followed` adds the follow state of a signed-in customer.
 */
export async function findStores(
  filters: StoreFilters,
  page: { cursor?: string | undefined; limit: number },
  followed?: (ids: string[]) => Promise<Set<string>>,
): Promise<StorePage> {
  const ids = await candidateIds(filters);
  const [contexts, counts] = await Promise.all([
    loadStoreContexts(ids, filters.now),
    countOffersByStore(ids, filters.now),
  ]);
  const search = filters.search?.toLowerCase();
  const rows = [...contexts.values()]
    .filter((store) => !filters.openNow || store.open.isOpen)
    .map((store) => {
      const name = normalizeArabic(store.name).toLowerCase();
      const match =
        search === undefined ? 0 : name.startsWith(search) ? 0 : name.includes(search) ? 1 : 2;
      const count = counts.get(store.id) ?? 0;
      const key: Key = [match, store.open.isOpen ? 0 : 1, -count, store.name, store.id];
      return { store, count, key };
    })
    .sort((a, b) => keyCompare(a.key, b.key));

  const after = page.cursor ? decodeCursor(page.cursor) : null;
  const rest = after ? rows.filter((row) => keyCompare(row.key, after) > 0) : rows;
  const slice = rest.slice(0, page.limit);
  const follows = followed ? await followed(slice.map((row) => row.store.id)) : null;
  const last = slice.at(-1);
  return {
    items: slice.map((row) =>
      toStoreCard(row.store, row.count, follows ? follows.has(row.store.id) : undefined),
    ),
    nextCursor:
      rest.length > page.limit && last
        ? Buffer.from(JSON.stringify(last.key)).toString("base64url")
        : null,
    total: rows.length,
  };
}
