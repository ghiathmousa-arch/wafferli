import { describe, expect, it } from "vitest";
import {
  type ActorType,
  checkTransition,
  type Fulfillment,
  isCancelledOrder,
  isOpenOrder,
  isSuccessfulOrder,
  ORDER_STATUSES,
  type OrderStatus,
} from "./order-status";

// Written out independently from docs/TECH-PLAN.md, not derived from the code.
const ALLOWED = new Set([
  "NEW>ACCEPTED:STORE:DELIVERY",
  "NEW>ACCEPTED:STORE:PICKUP",
  "NEW>REJECTED:STORE:DELIVERY",
  "NEW>REJECTED:STORE:PICKUP",
  "NEW>CANCELLED_BY_CUSTOMER:CUSTOMER:DELIVERY",
  "NEW>CANCELLED_BY_CUSTOMER:CUSTOMER:PICKUP",
  "NEW>AUTO_CANCELLED:SYSTEM:DELIVERY",
  "NEW>AUTO_CANCELLED:SYSTEM:PICKUP",
  "ACCEPTED>READY:STORE:DELIVERY",
  "ACCEPTED>READY:STORE:PICKUP",
  "READY>OUT_FOR_DELIVERY:STORE:DELIVERY",
  "OUT_FOR_DELIVERY>HANDED_OVER:STORE:DELIVERY",
  "OUT_FOR_DELIVERY>HANDED_OVER:STORE:PICKUP",
  "READY>HANDED_OVER:STORE:PICKUP",
  "OUT_FOR_DELIVERY>NOT_RECEIVED:STORE:DELIVERY",
  "OUT_FOR_DELIVERY>NOT_RECEIVED:STORE:PICKUP",
  "READY>NOT_RECEIVED:STORE:DELIVERY",
  "READY>NOT_RECEIVED:STORE:PICKUP",
  "ACCEPTED>CANCELLED_BY_STORE:STORE:DELIVERY",
  "ACCEPTED>CANCELLED_BY_STORE:STORE:PICKUP",
  "READY>CANCELLED_BY_STORE:STORE:DELIVERY",
  "READY>CANCELLED_BY_STORE:STORE:PICKUP",
  "HANDED_OVER>CONFIRMED:CUSTOMER:DELIVERY",
  "HANDED_OVER>CONFIRMED:CUSTOMER:PICKUP",
  "HANDED_OVER>CONFIRMED:SYSTEM:DELIVERY",
  "HANDED_OVER>CONFIRMED:SYSTEM:PICKUP",
  "HANDED_OVER>DISPUTED:CUSTOMER:DELIVERY",
  "HANDED_OVER>DISPUTED:CUSTOMER:PICKUP",
]);

const request = (
  from: OrderStatus,
  to: OrderStatus,
  actor: ActorType,
  fulfillment: Fulfillment = "DELIVERY",
) => ({ from, to, actor, fulfillment });

describe("checkTransition", () => {
  it("allows exactly the transitions in the plan, for every combination", () => {
    const accepted = new Set<string>();
    for (const from of ORDER_STATUSES)
      for (const to of ORDER_STATUSES)
        for (const actor of ["CUSTOMER", "STORE", "SYSTEM"] as const)
          for (const fulfillment of ["DELIVERY", "PICKUP"] as const) {
            const result = checkTransition({
              ...request(from, to, actor, fulfillment),
              reason: "سبب",
              reasonResponsibility: "STORE",
            });
            if (result.ok) accepted.add(`${from}>${to}:${actor}:${fulfillment}`);
          }
    expect(accepted).toEqual(ALLOWED);
  });

  it.each([
    ["NEW", "REJECTED"],
    ["ACCEPTED", "CANCELLED_BY_STORE"],
    ["READY", "CANCELLED_BY_STORE"],
  ] as const)("%s -> %s needs a reason, which decides responsibility", (from, to) => {
    const base = request(from, to, "STORE");
    expect(checkTransition(base)).toEqual({ ok: false, code: "REASON_REQUIRED" });
    expect(checkTransition({ ...base, reason: "  " })).toEqual({
      ok: false,
      code: "REASON_REQUIRED",
    });
    expect(checkTransition({ ...base, reason: "بطلب الزبون" })).toEqual({
      ok: false,
      code: "RESPONSIBILITY_REQUIRED",
    });
    expect(
      checkTransition({ ...base, reason: "بطلب الزبون", reasonResponsibility: "CUSTOMER" }),
    ).toEqual({ ok: true, responsibility: "CUSTOMER" });
  });

  it("fixes responsibility where the plan does, ignoring what the caller sends", () => {
    expect(
      checkTransition({
        ...request("NEW", "AUTO_CANCELLED", "SYSTEM"),
        reasonResponsibility: "CUSTOMER",
      }),
    ).toEqual({ ok: true, responsibility: "STORE" });
    expect(checkTransition(request("READY", "NOT_RECEIVED", "STORE"))).toEqual({
      ok: true,
      responsibility: "CUSTOMER",
    });
  });

  it("tells a wrong actor apart from an impossible transition", () => {
    expect(checkTransition(request("NEW", "ACCEPTED", "CUSTOMER"))).toEqual({
      ok: false,
      code: "ACTOR_NOT_ALLOWED",
    });
    expect(checkTransition(request("ACCEPTED", "CANCELLED_BY_CUSTOMER", "CUSTOMER"))).toEqual({
      ok: false,
      code: "TRANSITION_NOT_ALLOWED",
    });
  });

  it("lets an admin move between any two different statuses, with a reason", () => {
    for (const from of ORDER_STATUSES)
      for (const to of ORDER_STATUSES) {
        const base = request(from, to, "ADMIN");
        expect(checkTransition({ ...base, reason: "تصحيح" }).ok).toBe(from !== to);
        expect(checkTransition(base).ok).toBe(false);
      }
  });
});

describe("status groups", () => {
  it("classifies open and cancelled orders", () => {
    expect(ORDER_STATUSES.filter(isOpenOrder)).toEqual([
      "NEW",
      "ACCEPTED",
      "READY",
      "OUT_FOR_DELIVERY",
    ]);
    expect(ORDER_STATUSES.filter(isCancelledOrder)).toEqual([
      "REJECTED",
      "CANCELLED_BY_CUSTOMER",
      "AUTO_CANCELLED",
      "CANCELLED_BY_STORE",
    ]);
  });

  it("does not count an order with an open complaint as successful", () => {
    expect(isSuccessfulOrder({ status: "CONFIRMED", hasOpenComplaint: false })).toBe(true);
    expect(isSuccessfulOrder({ status: "CONFIRMED", hasOpenComplaint: true })).toBe(false);
    expect(isSuccessfulOrder({ status: "HANDED_OVER", hasOpenComplaint: false })).toBe(false);
  });
});
