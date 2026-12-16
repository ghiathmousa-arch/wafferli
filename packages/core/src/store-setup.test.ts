import { describe, expect, it } from "vitest";
import { canEditIdentity, canStoreEdit, missingSetupSteps } from "./store-setup";

describe("missingSetupSteps", () => {
  const ready = {
    hours: [{ isClosed: true }, { isClosed: false }],
    deliveryMode: "ALL_DAMASCUS" as const,
    zoneCount: 0,
    policyText: "التبديل خلال يومين",
  };

  it("accepts a complete store", () => {
    expect(missingSetupSteps(ready)).toEqual([]);
    expect(missingSetupSteps({ ...ready, deliveryMode: "PICKUP_ONLY" })).toEqual([]);
    expect(missingSetupSteps({ ...ready, deliveryMode: "ZONES", zoneCount: 1 })).toEqual([]);
  });

  it("wants at least one open day, zones for zone delivery, and a policy", () => {
    expect(missingSetupSteps({ ...ready, hours: [] })).toEqual(["HOURS"]);
    expect(missingSetupSteps({ ...ready, hours: [{ isClosed: true }] })).toEqual(["HOURS"]);
    expect(missingSetupSteps({ ...ready, deliveryMode: "ZONES" })).toEqual(["DELIVERY_ZONES"]);
    expect(missingSetupSteps({ ...ready, policyText: null })).toEqual(["POLICY"]);
    expect(missingSetupSteps({ ...ready, policyText: "  " })).toEqual(["POLICY"]);
  });
});

it("lets every store edit except closed and suspended ones", () => {
  const all = ["PENDING", "ACTIVE", "INACTIVE", "SUSPENDED", "CLOSED", "UNDER_REVIEW"] as const;
  expect(all.filter((status) => !canStoreEdit(status))).toEqual(["SUSPENDED", "CLOSED"]);
});

it("locks name and category once the store has been submitted", () => {
  expect(canEditIdentity({ status: "PENDING", submittedAt: null })).toBe(true);
  expect(canEditIdentity({ status: "PENDING", submittedAt: new Date() })).toBe(false);
  expect(canEditIdentity({ status: "ACTIVE", submittedAt: null })).toBe(false);
});
