/** PROVISIONAL lists (docs/REQUESTS.md): Ghiath confirms the wording and who is responsible. */
export const RESPONSIBILITIES = ["STORE", "CUSTOMER", "PLATFORM", "NONE"] as const;
export type ReasonResponsibility = (typeof RESPONSIBILITIES)[number];

export interface OrderReason {
  label: string;
  responsibility: ReasonResponsibility;
  noteRequired?: boolean;
}

/** The store refuses a NEW order. */
export const REJECT_REASONS = {
  SOLD_OUT: { label: "العرض خلص", responsibility: "STORE" },
  BUSY_OR_CLOSED: { label: "ضغط شغل / مسكّرين", responsibility: "STORE" },
  AREA_NOT_SERVED: { label: "ما منوصّل لهالمنطقة", responsibility: "STORE" },
  BAD_CUSTOMER_INFO: { label: "معلومات الزبون ناقصة أو غلط", responsibility: "CUSTOMER" },
  SUSPICIOUS: { label: "طلب مشبوه", responsibility: "NONE" },
  OTHER: { label: "غير هيك", responsibility: "NONE", noteRequired: true },
} as const satisfies Record<string, OrderReason>;

/** The store cancels an order it had accepted. */
export const STORE_CANCEL_REASONS = {
  CUSTOMER_REQUEST: { label: "بطلب الزبون", responsibility: "CUSTOMER" },
  OUT_OF_STOCK: { label: "خلصت المواد", responsibility: "STORE" },
  DELIVERY_PROBLEM: { label: "مشكلة بالتوصيل", responsibility: "STORE" },
  CUSTOMER_UNREACHABLE: { label: "الزبون ما عم يرد", responsibility: "CUSTOMER" },
  OTHER: { label: "غير هيك", responsibility: "NONE", noteRequired: true },
} as const satisfies Record<string, OrderReason>;

/** An admin refuses an offer. PROVISIONAL, like the lists above. */
export const OFFER_REJECT_REASONS = {
  BAD_IMAGE: "الصورة مو واضحة أو مو للعرض",
  INCOMPLETE: "المعلومات ناقصة أو مو واضحة",
  MISLEADING_PRICE: "السعر أو الخصم مو حقيقي",
  NOT_ALLOWED: "العرض مو مسموح بوفرلي",
  DUPLICATE: "العرض مكرر",
  OTHER: "غير هيك",
} as const;

export type OfferRejectReasonCode = keyof typeof OFFER_REJECT_REASONS;
export type RejectReasonCode = keyof typeof REJECT_REASONS;
export type StoreCancelReasonCode = keyof typeof STORE_CANCEL_REASONS;

/** What to store in OrderEvent: `reason` text plus who is responsible. */
export function describeReason(
  reason: OrderReason,
  note?: string,
): { reason: string; responsibility: ReasonResponsibility } {
  return {
    reason: note ? `${reason.label}: ${note}` : reason.label,
    responsibility: reason.responsibility,
  };
}
