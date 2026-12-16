import {
  DEFAULT_OPEN_ORDER_LIMITS,
  OFFER_STATES,
  ORDER_STATUSES,
  type ActorType as CoreActorType,
  type BrandStatus as CoreBrandStatus,
  type Fulfillment as CoreFulfillment,
  type Responsibility as CoreResponsibility,
} from "@wafferli/core";
import { OFFER_STATE_FILTERS, SETTINGS } from "@wafferli/shared";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  OrderStatus,
  type ActorType,
  type BrandStatus,
  type Fulfillment,
  type Responsibility,
} from "../generated/prisma/enums";

describe("database enums match packages/core", () => {
  it("has the same order statuses", () => {
    expect(Object.values(OrderStatus).sort()).toEqual([...ORDER_STATUSES].sort());
  });

  // Checked by `pnpm typecheck`.
  it("has the same actor, responsibility, fulfillment and brand status types", () => {
    expectTypeOf<ActorType>().toEqualTypeOf<CoreActorType>();
    expectTypeOf<Responsibility>().toEqualTypeOf<CoreResponsibility>();
    expectTypeOf<Fulfillment>().toEqualTypeOf<CoreFulfillment>();
    expectTypeOf<BrandStatus>().toEqualTypeOf<CoreBrandStatus>();
  });
});

it("filters by the same offer states that core computes", () => {
  expect(OFFER_STATE_FILTERS).toEqual(OFFER_STATES);
});

it("seeds the same open order limits that core defaults to", () => {
  expect(SETTINGS.openOrderLimits.default).toEqual(DEFAULT_OPEN_ORDER_LIMITS);
});
