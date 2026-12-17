import { normalizeArabic } from "@wafferli/core";
import type { OfferCard, searchQuerySchema, StoreCard } from "@wafferli/shared";
import type { z } from "zod";
import { invalidField } from "@/server/http/api-error";
import { followedStoreIds } from "@/server/customer/viewer";
import { loadOfferCards } from "./cards";
import { countOffers, findOfferIds, type OfferFilters, type OfferSort } from "./offer-query";
import { findStores } from "./stores";

type SearchQuery = z.output<typeof searchQuerySchema>;

const SORTS: Record<SearchQuery["sort"], OfferSort> = {
  relevance: "relevance",
  price_low: "price_low",
  price_high: "price_high",
  discount: "discount",
  ending: "ending",
};

/**
 * Arabic search over offer titles and store names. Both sides are normalized
 * the same way (أ/إ/آ → ا, ة → ه, ى → ي...), and pg_trgm finds near spellings.
 * The filters narrow the offers; the stores tab only uses the category.
 */
export async function search(
  query: SearchQuery,
  now: Date,
  customerId: string | null,
): Promise<{
  counts: { offers: number; stores: number };
  items: (OfferCard | StoreCard)[];
  nextCursor: string | null;
}> {
  const term = normalizeArabic(query.q).toLowerCase();
  if (term.length === 0) throw invalidField("q", "اكتب شو بدك تدوّر");
  if (
    query.minPrice !== undefined &&
    query.maxPrice !== undefined &&
    query.minPrice > query.maxPrice
  ) {
    throw invalidField("maxPrice", "السعر الأعلى أقل من الأدنى");
  }

  const offerFilters: OfferFilters = {
    now,
    search: term,
    categoryId: query.category,
    minDiscount: query.minDiscount,
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
    delivery: query.delivery ? { areaId: query.area } : undefined,
  };
  const storeFilters = { now, search: term, categoryId: query.category };
  const page = { cursor: query.cursor, limit: query.limit };

  if (query.type === "offers") {
    const [offers, found, stores] = await Promise.all([
      countOffers(offerFilters),
      findOfferIds(offerFilters, SORTS[query.sort], page),
      findStores(storeFilters, { limit: 1 }),
    ]);
    return {
      counts: { offers, stores: stores.total },
      items: await loadOfferCards(found.ids, now),
      nextCursor: found.nextCursor,
    };
  }

  const [offers, stores] = await Promise.all([
    countOffers(offerFilters),
    findStores(
      storeFilters,
      page,
      customerId ? (ids) => followedStoreIds(customerId, ids) : undefined,
    ),
  ]);
  return {
    counts: { offers, stores: stores.total },
    items: stores.items,
    nextCursor: stores.nextCursor,
  };
}
