import { publicRating } from "@wafferli/core";
import { getPrisma } from "@wafferli/db";
import {
  IMAGE_WIDTHS,
  sizedImageUrl,
  type OfferDetails,
  type StoreDetails,
  type StoreSummary,
} from "@wafferli/shared";
import { foundOrThrow } from "@/server/auth/ownership";
import { toProgramView } from "@/server/customer/loyalty";
import { viewerOfStore } from "@/server/customer/viewer";
import { cardOfferSelect, loadOfferCards, toOfferCard } from "./cards";
import { countOffers, findOfferIds } from "./offer-query";
import { loadStoreContexts, toOpenView, type StoreContext } from "./store-context";
import { visibleOfferWhere } from "./visibility";

/** Offers on the store page before "more". */
export const STORE_PAGE_OFFERS = 20;

const summary = (store: StoreContext): StoreSummary => ({
  id: store.id,
  name: store.name,
  logoUrl: sizedImageUrl(store.logoUrl, IMAGE_WIDTHS.logo),
  areaName: store.branch.areaName,
  address: store.branch.address,
  open: toOpenView(store.open),
});

async function visibleStore(brandId: string, now: Date): Promise<StoreContext> {
  return foundOrThrow((await loadStoreContexts([brandId], now)).get(brandId) ?? null);
}

/** Offer details; NOT_FOUND unless a customer may see it now. */
export async function getOfferDetails(
  id: string,
  now: Date,
  customerId: string | null,
): Promise<OfferDetails> {
  const offer = foundOrThrow(
    await getPrisma().offer.findFirst({
      where: { id, ...visibleOfferWhere(now) },
      select: {
        ...cardOfferSelect,
        description: true,
        optionGroups: {
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: {
            group: {
              select: {
                id: true,
                name: true,
                required: true,
                minSelect: true,
                maxSelect: true,
                values: {
                  orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
                  select: { id: true, name: true, extraPrice: true },
                },
              },
            },
          },
        },
      },
    }),
  );
  const store = await visibleStore(offer.brandId, now);
  return {
    // The card's short store is replaced by the summary below.
    ...toOfferCard(offer, store, now),
    description: offer.description,
    imageLargeUrl: sizedImageUrl(offer.imageUrl, IMAGE_WIDTHS.details),
    saving: offer.priceBefore === null ? 0 : Math.max(0, offer.priceBefore - offer.priceAfter),
    canOrder: !offer.soldOut && store.open.isOpen,
    optionGroups: offer.optionGroups.map(({ group }) => group),
    store: summary(store),
    delivery: store.delivery,
    policyText: store.policyText,
    acceptedPayments: store.acceptedPayments,
    ...(customerId ? { viewer: await viewerOfStore(customerId, store.id) } : {}),
  };
}

/** The store page; NOT_FOUND unless a customer may see the store now. */
export async function getStoreDetails(
  id: string,
  now: Date,
  customerId: string | null,
): Promise<StoreDetails> {
  const store = await visibleStore(id, now);
  const prisma = getPrisma();
  const [ratings, program, liveOfferCount, firstPage, newest] = await Promise.all([
    prisma.rating.aggregate({ where: { brandId: id }, _count: true, _sum: { stars: true } }),
    prisma.loyaltyProgram.findUnique({ where: { brandId: id } }),
    countOffers({ now, brandId: id }),
    findOfferIds({ now, brandId: id }, "ending", { limit: STORE_PAGE_OFFERS }),
    prisma.offer.findFirst({
      where: { brandId: id, ...visibleOfferWhere(now) },
      orderBy: [{ startsAt: "desc" }, { id: "desc" }],
      select: { imageUrl: true },
    }),
  ]);
  const offers = await loadOfferCards(firstPage.ids, now, new Map([[id, store]]));
  return {
    ...summary(store),
    coverUrl: sizedImageUrl(newest?.imageUrl ?? null, IMAGE_WIDTHS.details),
    categoryName: store.categoryName,
    phone: store.branch.phone,
    hours: store.branch.hours,
    rating: publicRating(ratings._count, ratings._sum.stars ?? 0),
    delivery: store.delivery,
    policyText: store.policyText,
    acceptedPayments: store.acceptedPayments,
    loyaltyProgram: toProgramView(program),
    liveOfferCount,
    offers: { items: offers, nextCursor: firstPage.nextCursor },
    ...(customerId ? { viewer: await viewerOfStore(customerId, id) } : {}),
  };
}
