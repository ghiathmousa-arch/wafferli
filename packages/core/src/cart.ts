export interface CartOffer {
  brandId: string;
  startsAt: Date;
  /** null = no end date */
  endsAt: Date | null;
  soldOut: boolean;
  hidden: boolean;
  reviewStatus: "PENDING" | "APPROVED" | "REJECTED";
  deletedAt: Date | null;
}

export interface CartOptionGroup {
  id: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  valueIds: readonly string[];
}

export interface CartItem {
  offer: CartOffer;
  optionGroups: readonly CartOptionGroup[];
  selectedValueIds: readonly string[];
}

export type OfferProblem = "OFFER_UNAVAILABLE" | "OFFER_EXPIRED" | "OFFER_SOLD_OUT";
export type OptionProblem = "OPTION_INVALID" | "OPTION_TOO_FEW" | "OPTION_TOO_MANY";
export type CartProblem = "CART_EMPTY" | "CART_MIXED_STORES" | OfferProblem | OptionProblem;

export function checkOffer(offer: CartOffer, now: Date): OfferProblem | null {
  if (
    offer.deletedAt !== null ||
    offer.hidden ||
    offer.reviewStatus !== "APPROVED" ||
    now < offer.startsAt
  ) {
    return "OFFER_UNAVAILABLE";
  }
  if (offer.endsAt !== null && now >= offer.endsAt) return "OFFER_EXPIRED";
  if (offer.soldOut) return "OFFER_SOLD_OUT";
  return null;
}

/** An optional group may be skipped entirely; once used, its minimum applies. */
export function checkOptions(
  groups: readonly CartOptionGroup[],
  selectedValueIds: readonly string[],
): OptionProblem | null {
  const selected = new Set(selectedValueIds);
  const known = new Set(groups.flatMap((group) => group.valueIds));
  if (selected.size !== selectedValueIds.length) return "OPTION_INVALID";
  if (selectedValueIds.some((id) => !known.has(id))) return "OPTION_INVALID";

  for (const group of groups) {
    const count = group.valueIds.filter((id) => selected.has(id)).length;
    if (count === 0 && !group.required) continue;
    if (count < Math.max(group.minSelect, 1)) return "OPTION_TOO_FEW";
    if (count > group.maxSelect) return "OPTION_TOO_MANY";
  }
  return null;
}

/** Returns the first problem found, with the index of the offending item. */
export function checkCart(
  items: readonly CartItem[],
  now: Date,
): { ok: true } | { ok: false; code: CartProblem; itemIndex?: number } {
  const brandId = items[0]?.offer.brandId;
  if (brandId === undefined) return { ok: false, code: "CART_EMPTY" };

  for (const [itemIndex, item] of items.entries()) {
    if (item.offer.brandId !== brandId) return { ok: false, code: "CART_MIXED_STORES", itemIndex };
    const code =
      checkOffer(item.offer, now) ?? checkOptions(item.optionGroups, item.selectedValueIds);
    if (code) return { ok: false, code, itemIndex };
  }
  return { ok: true };
}
