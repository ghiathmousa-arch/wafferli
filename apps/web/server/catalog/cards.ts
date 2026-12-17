import { discountPercent, timeLeftLabel } from "@wafferli/core";
import { getPrisma } from "@wafferli/db";
import { IMAGE_WIDTHS, sizedImageUrl, type OfferCard, type StoreCard } from "@wafferli/shared";
import { loadStoreContexts, toOpenView, type StoreContext } from "./store-context";
import { visibleOfferWhere } from "./visibility";

export const cardOfferSelect = {
  id: true,
  brandId: true,
  title: true,
  imageUrl: true,
  kind: true,
  priceBefore: true,
  priceAfter: true,
  endsAt: true,
  soldOut: true,
} as const;

export interface CardOfferRow {
  id: string;
  brandId: string;
  title: string;
  imageUrl: string | null;
  kind: "DISCOUNT" | "FIXED";
  priceBefore: number | null;
  priceAfter: number;
  endsAt: Date | null;
  soldOut: boolean;
}

export function toOfferCard(offer: CardOfferRow, store: StoreContext, now: Date): OfferCard {
  return {
    id: offer.id,
    title: offer.title,
    imageUrl: sizedImageUrl(offer.imageUrl, IMAGE_WIDTHS.card),
    kind: offer.kind,
    priceBefore: offer.priceBefore,
    priceAfter: offer.priceAfter,
    discountPercent: discountPercent(offer.priceBefore, offer.priceAfter),
    endsAt: offer.endsAt?.toISOString() ?? null,
    timeLeft: timeLeftLabel(offer.endsAt, now),
    soldOut: offer.soldOut,
    store: {
      id: store.id,
      name: store.name,
      areaName: store.branch.areaName,
      open: toOpenView(store.open),
    },
  };
}

export function toStoreCard(
  store: StoreContext,
  liveOfferCount: number,
  following?: boolean,
): StoreCard {
  return {
    id: store.id,
    name: store.name,
    logoUrl: sizedImageUrl(store.logoUrl, IMAGE_WIDTHS.logo),
    categoryName: store.categoryName,
    areaName: store.branch.areaName,
    open: toOpenView(store.open),
    liveOfferCount,
    ...(following === undefined ? {} : { following }),
  };
}

/**
 * Cards for these ids, in the same order. Ids that stopped being visible in the
 * meantime are dropped. `contexts` may already hold some of the stores.
 */
export async function loadOfferCards(
  ids: readonly string[],
  now: Date,
  contexts?: Map<string, StoreContext>,
): Promise<OfferCard[]> {
  if (ids.length === 0) return [];
  const rows = await getPrisma().offer.findMany({
    where: { id: { in: [...ids] }, ...visibleOfferWhere(now) },
    select: cardOfferSelect,
  });
  const known = contexts ?? new Map<string, StoreContext>();
  const missing = rows.map((row) => row.brandId).filter((id) => !known.has(id));
  for (const [id, context] of await loadStoreContexts(missing, now)) known.set(id, context);

  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    const store = row && known.get(row.brandId);
    return row && store ? [toOfferCard(row, store, now)] : [];
  });
}
