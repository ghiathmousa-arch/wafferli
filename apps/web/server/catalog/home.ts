import { damascusDay } from "@wafferli/core";
import { getPrisma, Prisma } from "@wafferli/db";
import {
  IMAGE_WIDTHS,
  sizedImageUrl,
  type HomeData,
  type HomeSlide,
  type OfferCard,
  type OfferSection,
  type Page,
  type StoreCard,
} from "@wafferli/shared";
import { loadOfferCards, toStoreCard } from "./cards";
import { countOffers, findOfferIds, type OfferFilters, type OfferSort } from "./offer-query";
import { loadStoreContexts, type StoreContext } from "./store-context";
import { visibleOfferSql } from "./visibility";

/** Items per home section; "عرض الكل" pages through the rest. */
export const HOME_SECTION_SIZE = 10;
const HOME_STORES = 12;
const SLIDES = 4;

/** What each "عرض الكل" lists, and in which order. */
export function sectionQuery(
  section: OfferSection,
  now: Date,
): { filters: OfferFilters; sort: OfferSort } {
  switch (section) {
    case "ending":
      return { filters: { now, endsBefore: damascusDay(now).end }, sort: "ending" };
    case "strong":
      return { filters: { now, minDiscount: 1 }, sort: "discount" };
    case "new":
      return { filters: { now }, sort: "new" };
    case "all":
      return { filters: { now }, sort: "ending" };
  }
}

async function section(
  name: OfferSection,
  now: Date,
  categoryId: string | undefined,
  limit: number,
) {
  const { filters, sort } = sectionQuery(name, now);
  return findOfferIds({ ...filters, categoryId }, sort, { limit });
}

/** DailyFeature rows hold the calendar day in Damascus. */
function todayInDamascus(now: Date): Date {
  const noon = new Date(damascusDay(now).start.getTime() + 12 * 3_600_000);
  return new Date(`${noon.toISOString().slice(0, 10)}T00:00:00Z`);
}

/** The stores with the most live offers, with that count. A store has one category. */
async function topStores(now: Date, categoryId: string | undefined): Promise<Map<string, number>> {
  const rows = await getPrisma().$queryRaw<{ brandId: string; count: bigint }[]>`
    SELECT o."brandId", count(*) AS count
    FROM "Offer" o JOIN "Brand" b ON b."id" = o."brandId"
    WHERE ${visibleOfferSql(now)}
      ${categoryId ? Prisma.sql`AND b."categoryId" = ${categoryId}` : Prisma.empty}
    GROUP BY o."brandId"
    ORDER BY count(*) DESC, o."brandId"
    LIMIT ${HOME_STORES}`;
  return new Map(rows.map((row) => [row.brandId, Number(row.count)]));
}

async function dailySlide(now: Date): Promise<HomeSlide | null> {
  const feature = await getPrisma().dailyFeature.findUnique({
    where: { date: todayInDamascus(now) },
    select: { category: { select: { id: true, name: true, icon: true, active: true } } },
  });
  if (!feature?.category.active) return null;
  const { id, name, icon } = feature.category;
  const category = { id, name, icon };
  const filters = { now, categoryId: category.id };
  const [offerCount, top] = await Promise.all([
    countOffers(filters),
    findOfferIds(filters, "discount", { limit: 1 }),
  ]);
  if (offerCount === 0) return null;
  const image = top.ids[0]
    ? await getPrisma().offer.findUnique({ where: { id: top.ids[0] }, select: { imageUrl: true } })
    : null;
  return {
    type: "DAILY",
    category,
    offerCount,
    imageUrl: sizedImageUrl(image?.imageUrl ?? null, IMAGE_WIDTHS.details),
  };
}

/**
 * Everything the home screen shows, in one request. The category chip narrows
 * the sections and stores; the slider stays the same for everybody.
 */
export async function getHome(now: Date, categoryId: string | undefined): Promise<HomeData> {
  const prisma = getPrisma();
  const [categories, daily, slider, ending, strongest, fresh, storeCounts] = await Promise.all([
    prisma.category.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, icon: true },
    }),
    dailySlide(now),
    section("strong", now, undefined, SLIDES),
    section("ending", now, categoryId, HOME_SECTION_SIZE),
    section("strong", now, categoryId, HOME_SECTION_SIZE),
    section("new", now, categoryId, HOME_SECTION_SIZE),
    topStores(now, categoryId),
  ]);
  const storeIds = [...storeCounts.keys()];

  const sliderIds = slider.ids.slice(0, daily ? SLIDES - 1 : SLIDES);
  const contexts: Map<string, StoreContext> = await loadStoreContexts(storeIds, now);
  const cards = await loadOfferCards(
    [...new Set([...sliderIds, ...ending.ids, ...strongest.ids, ...fresh.ids])],
    now,
    contexts,
  );
  const byId = new Map(cards.map((card) => [card.id, card]));
  const pick = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  const page = (found: { ids: string[]; nextCursor: string | null }): Page<OfferCard> => ({
    items: pick(found.ids),
    nextCursor: found.nextCursor,
  });

  const stores: StoreCard[] = storeIds.flatMap((id) => {
    const store = contexts.get(id);
    return store ? [toStoreCard(store, storeCounts.get(id) ?? 0)] : [];
  });

  return {
    categories,
    slider: [
      ...(daily ? [daily] : []),
      ...pick(sliderIds).map((offer) => ({ type: "OFFER" as const, offer })),
    ],
    endingToday: page(ending),
    strongest: page(strongest),
    fresh: page(fresh),
    stores: { items: stores, nextCursor: null },
    featured: [],
  };
}
