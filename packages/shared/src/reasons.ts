export const RESPONSIBILITIES = ["STORE", "CUSTOMER", "PLATFORM", "NONE"] as const;
export type ReasonResponsibility = (typeof RESPONSIBILITIES)[number];

export interface OrderReason {
  label: string;
  responsibility: ReasonResponsibility;
  noteRequired?: boolean;
}

/**
 * The store refuses a NEW order. PROVISIONAL, like STORE_CANCEL_REASONS
 * (docs/REQUESTS.md): Ghiath confirms the wording and who is responsible.
 */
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

/** An admin refuses an offer. Wording from docs/design/screens/AdminReviewReject. */
export const OFFER_REJECT_REASONS = {
  BAD_IMAGE: "صورة غير واضحة",
  MISLEADING_PRICE: "السعر غير منطقي",
  NOT_AN_OFFER: "مو عرض حقيقي",
  OTHER: "غير هيك",
} as const;

/**
 * A customer complains about an order. Complaint.reason stores the code, not the
 * label. The responsibility is only where the complaint starts: the admin sets
 * the final one.
 */
export const COMPLAINT_REASONS = {
  NOT_DELIVERED: { label: "الطلب ما وصل", responsibility: "STORE" },
  MISSING_OR_WRONG: { label: "ناقص أو غلط", responsibility: "STORE" },
  NOT_AS_DESCRIBED: { label: "مختلف عن الصورة أو الوصف", responsibility: "STORE" },
  PRICE_MISMATCH: { label: "السعر مختلف عن الفاتورة", responsibility: "STORE" },
  LATE: { label: "تأخير كبير", responsibility: "STORE" },
  OTHER: { label: "غير هيك", responsibility: "NONE" },
} as const satisfies Record<string, OrderReason>;

export type ComplaintReasonCode = keyof typeof COMPLAINT_REASONS;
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
