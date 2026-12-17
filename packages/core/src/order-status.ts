export const ORDER_STATUSES = [
  "NEW",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED_BY_CUSTOMER",
  "AUTO_CANCELLED",
  "READY",
  "OUT_FOR_DELIVERY",
  "HANDED_OVER",
  "NOT_RECEIVED",
  "CANCELLED_BY_STORE",
  "CONFIRMED",
  "DISPUTED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type ActorType = "CUSTOMER" | "STORE" | "ADMIN" | "SYSTEM";
export type Responsibility = "CUSTOMER" | "STORE" | "PLATFORM" | "NONE";
export type Fulfillment = "DELIVERY" | "PICKUP";

interface TransitionRule {
  from: OrderStatus;
  to: OrderStatus;
  actors: readonly ActorType[];
  /** Only for this fulfillment; omitted = both. */
  fulfillment?: Fulfillment;
  /** "BY_REASON": a reason is mandatory and decides who is responsible. */
  responsibility: Responsibility | "BY_REASON";
}

const RULES: readonly TransitionRule[] = [
  { from: "NEW", to: "ACCEPTED", actors: ["STORE"], responsibility: "NONE" },
  { from: "NEW", to: "REJECTED", actors: ["STORE"], responsibility: "BY_REASON" },
  {
    from: "NEW",
    to: "CANCELLED_BY_CUSTOMER",
    actors: ["CUSTOMER"],
    responsibility: "CUSTOMER",
  },
  { from: "NEW", to: "AUTO_CANCELLED", actors: ["SYSTEM"], responsibility: "STORE" },
  { from: "ACCEPTED", to: "READY", actors: ["STORE"], responsibility: "NONE" },
  {
    from: "READY",
    to: "OUT_FOR_DELIVERY",
    actors: ["STORE"],
    fulfillment: "DELIVERY",
    responsibility: "NONE",
  },
  { from: "OUT_FOR_DELIVERY", to: "HANDED_OVER", actors: ["STORE"], responsibility: "NONE" },
  {
    from: "READY",
    to: "HANDED_OVER",
    actors: ["STORE"],
    fulfillment: "PICKUP",
    responsibility: "NONE",
  },
  { from: "OUT_FOR_DELIVERY", to: "NOT_RECEIVED", actors: ["STORE"], responsibility: "CUSTOMER" },
  { from: "READY", to: "NOT_RECEIVED", actors: ["STORE"], responsibility: "CUSTOMER" },
  { from: "ACCEPTED", to: "CANCELLED_BY_STORE", actors: ["STORE"], responsibility: "BY_REASON" },
  { from: "READY", to: "CANCELLED_BY_STORE", actors: ["STORE"], responsibility: "BY_REASON" },
  {
    from: "HANDED_OVER",
    to: "CONFIRMED",
    actors: ["CUSTOMER", "SYSTEM"],
    responsibility: "NONE",
  },
  { from: "HANDED_OVER", to: "DISPUTED", actors: ["CUSTOMER"], responsibility: "NONE" },
];

export interface TransitionRequest {
  from: OrderStatus;
  to: OrderStatus;
  actor: ActorType;
  fulfillment: Fulfillment;
  reason?: string;
  /** Who the chosen reason blames. Used only where the reason decides, and for admins. */
  reasonResponsibility?: Responsibility;
}

export type TransitionResult =
  | { ok: true; responsibility: Responsibility }
  | {
      ok: false;
      code:
        | "TRANSITION_NOT_ALLOWED"
        | "ACTOR_NOT_ALLOWED"
        | "REASON_REQUIRED"
        | "RESPONSIBILITY_REQUIRED";
    };

/**
 * Anything outside the table in docs/TECH-PLAN.md is refused. The caller must
 * still update the row conditionally on `from`, in one transaction with the
 * OrderEvent, to survive two simultaneous clicks.
 */
export function checkTransition(request: TransitionRequest): TransitionResult {
  const { from, to, actor, fulfillment, reasonResponsibility } = request;
  const hasReason = Boolean(request.reason?.trim());

  if (from === to) return { ok: false, code: "TRANSITION_NOT_ALLOWED" };

  if (actor === "ADMIN") {
    if (!hasReason) return { ok: false, code: "REASON_REQUIRED" };
    return { ok: true, responsibility: reasonResponsibility ?? "NONE" };
  }

  const rule = RULES.find(
    (r) =>
      r.from === from &&
      r.to === to &&
      (r.fulfillment === undefined || r.fulfillment === fulfillment),
  );
  if (!rule) return { ok: false, code: "TRANSITION_NOT_ALLOWED" };
  if (!rule.actors.includes(actor)) return { ok: false, code: "ACTOR_NOT_ALLOWED" };

  if (rule.responsibility === "BY_REASON") {
    if (!hasReason) return { ok: false, code: "REASON_REQUIRED" };
    if (!reasonResponsibility) return { ok: false, code: "RESPONSIBILITY_REQUIRED" };
    return { ok: true, responsibility: reasonResponsibility };
  }
  return { ok: true, responsibility: rule.responsibility };
}

/** Still in progress; these count against the customer's open-order limit. */
export const OPEN_ORDER_STATUSES = [
  "NEW",
  "ACCEPTED",
  "READY",
  "OUT_FOR_DELIVERY",
] as const satisfies readonly OrderStatus[];
const OPEN_STATUSES: readonly OrderStatus[] = OPEN_ORDER_STATUSES;
const CANCELLED_STATUSES: readonly OrderStatus[] = [
  "REJECTED",
  "CANCELLED_BY_CUSTOMER",
  "AUTO_CANCELLED",
  "CANCELLED_BY_STORE",
];

/** Still in progress. An order stops being open once it is handed over. */
export function isOpenOrder(status: OrderStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

export function isCancelledOrder(status: OrderStatus): boolean {
  return CANCELLED_STATUSES.includes(status);
}

/** An order with an open complaint never counts as successful. */
export function isSuccessfulOrder(order: {
  status: OrderStatus;
  hasOpenComplaint: boolean;
}): boolean {
  return order.status === "CONFIRMED" && !order.hasOpenComplaint;
}
