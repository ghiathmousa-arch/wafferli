export type PlacementProblem =
  "CUSTOMER_BANNED" | "STORE_CLOSED" | "TOO_MANY_OPEN_ORDERS" | "BELOW_MIN_ORDER" | "TOTAL_CHANGED";

/**
 * Conditions for creating a NEW order, on top of checkCart and
 * resolveDeliveryFee. Amounts must come from the server's own calculation;
 * `expectedTotal` is only what the customer saw on screen.
 */
export function checkPlacement(input: {
  customerBanned: boolean;
  storeAcceptingOrders: boolean;
  openOrderCount: number;
  openOrderLimit: number;
  subtotal: number;
  minOrder: number;
  total: number;
  expectedTotal: number;
}): { ok: true } | { ok: false; code: PlacementProblem } {
  if (input.customerBanned) return { ok: false, code: "CUSTOMER_BANNED" };
  if (!input.storeAcceptingOrders) return { ok: false, code: "STORE_CLOSED" };
  if (input.openOrderCount >= input.openOrderLimit) {
    return { ok: false, code: "TOO_MANY_OPEN_ORDERS" };
  }
  if (input.subtotal < input.minOrder) return { ok: false, code: "BELOW_MIN_ORDER" };
  if (input.total !== input.expectedTotal) return { ok: false, code: "TOTAL_CHANGED" };
  return { ok: true };
}
