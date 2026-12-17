import { describe, expect, it } from "vitest";
import {
  countLoyaltyOrders,
  getLoyaltyProgress,
  getNextOrderReward,
  type LoyaltyOrder,
  type LoyaltyProgram,
  toLoyaltyProgram,
} from "./loyalty";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));
const order = (n: number, overrides: Partial<LoyaltyOrder> = {}): LoyaltyOrder => ({
  status: "CONFIRMED",
  createdAt: day(n),
  confirmedAt: new Date(day(n).getTime() + 3_600_000),
  hasOpenComplaint: false,
  usedReward: false,
  ...overrides,
});
const orders = (...days: number[]) => days.map((n) => order(n));
const program: LoyaltyProgram = {
  active: true,
  everyN: 5,
  reward: { type: "PERCENT", percent: 20, maxDiscount: 100 },
};

describe("getNextOrderReward", () => {
  it("rewards the Nth order, not earlier", () => {
    expect(getNextOrderReward(program, orders(1, 2, 3))).toBeNull();
    expect(getNextOrderReward(program, orders(1, 2, 3, 4))).toEqual(program.reward);
  });

  it("gives nothing without an active program", () => {
    expect(getNextOrderReward(null, orders(1, 2, 3, 4))).toBeNull();
    expect(getNextOrderReward({ ...program, active: false }, orders(1, 2, 3, 4))).toBeNull();
  });

  it("starts over once the reward is used, even while that order is in progress", () => {
    const history = [
      ...orders(1, 2, 3, 4),
      order(5, { status: "NEW", confirmedAt: null, usedReward: true }),
    ];
    expect(countLoyaltyOrders(history)).toBe(0);
    expect(getNextOrderReward(program, history)).toBeNull();
  });

  it("does not count the reward order towards the next reward", () => {
    const used = [...orders(1, 2, 3, 4), order(5, { usedReward: true })];
    expect(getNextOrderReward(program, [...used, ...orders(6, 7, 8)])).toBeNull();
    expect(getNextOrderReward(program, [...used, ...orders(6, 7, 8, 9)])).toEqual(program.reward);
  });

  it.each(["REJECTED", "CANCELLED_BY_CUSTOMER", "AUTO_CANCELLED", "CANCELLED_BY_STORE"] as const)(
    "returns the reward when the order that used it ends as %s",
    (status) => {
      const history = [
        ...orders(1, 2, 3, 4),
        order(5, { status, confirmedAt: null, usedReward: true }),
      ];
      expect(getNextOrderReward(program, history)).toEqual(program.reward);
    },
  );

  it("does not return the reward when the customer never received the order", () => {
    const history = [
      ...orders(1, 2, 3, 4),
      order(5, { status: "NOT_RECEIVED", confirmedAt: null, usedReward: true }),
    ];
    expect(getNextOrderReward(program, history)).toBeNull();
  });
});

describe("countLoyaltyOrders", () => {
  it("skips unconfirmed orders and orders with an open complaint", () => {
    expect(
      countLoyaltyOrders([
        order(1),
        order(2, { hasOpenComplaint: true }),
        order(3, { status: "HANDED_OVER", confirmedAt: null }),
        order(4, { status: "DISPUTED", confirmedAt: null }),
      ]),
    ).toBe(1);
  });

  it("keeps an order that was in progress when the reward was used", () => {
    expect(
      countLoyaltyOrders([order(1, { confirmedAt: day(3) }), order(2, { usedReward: true })]),
    ).toBe(1);
  });

  it("does not depend on the order of the list", () => {
    const history = [...orders(1, 2), order(3, { usedReward: true }), ...orders(4, 5)];
    expect(countLoyaltyOrders(history)).toBe(2);
    expect(countLoyaltyOrders([...history].reverse())).toBe(2);
  });
});

describe("getLoyaltyProgress", () => {
  const every3: LoyaltyProgram = {
    active: true,
    everyN: 3,
    reward: { type: "PERCENT", percent: 20, maxDiscount: 150 },
  };

  it("counts towards the reward order", () => {
    expect(getLoyaltyProgress(every3, [])).toEqual({
      everyN: 3,
      reward: every3.reward,
      count: 0,
      nextOrderNumber: 1,
      ordersBeforeReward: 2,
      nextOrderRewarded: false,
    });
    expect(getLoyaltyProgress(every3, orders(1))).toMatchObject({
      nextOrderNumber: 2,
      ordersBeforeReward: 1,
      nextOrderRewarded: false,
    });
    expect(getLoyaltyProgress(every3, orders(1, 2))).toMatchObject({
      nextOrderNumber: 3,
      ordersBeforeReward: 0,
      nextOrderRewarded: true,
    });
  });

  it("agrees with getNextOrderReward", () => {
    for (let n = 0; n < 6; n++) {
      const history = orders(...Array.from({ length: n }, (_, i) => i + 1));
      expect(getLoyaltyProgress(every3, history)?.nextOrderRewarded).toBe(
        getNextOrderReward(every3, history) !== null,
      );
    }
  });

  it("never goes past the reward order", () => {
    expect(getLoyaltyProgress(every3, orders(1, 2, 3, 4))).toMatchObject({
      count: 2,
      nextOrderNumber: 3,
    });
  });

  it("is null without an active program", () => {
    expect(getLoyaltyProgress(null, orders(1))).toBeNull();
    expect(getLoyaltyProgress({ ...every3, active: false }, orders(1))).toBeNull();
  });
});

describe("toLoyaltyProgram", () => {
  const row = {
    active: true,
    everyN: 4,
    rewardType: "PERCENT",
    percent: 15,
    maxDiscount: null,
  } as const;

  it("is null without a program", () => {
    expect(toLoyaltyProgram(null)).toBeNull();
  });

  it("maps a percent program, keeping a missing cap as no cap", () => {
    expect(toLoyaltyProgram(row)).toEqual({
      active: true,
      everyN: 4,
      reward: { type: "PERCENT", percent: 15, maxDiscount: null },
    });
  });

  it("maps a free delivery program", () => {
    expect(toLoyaltyProgram({ ...row, rewardType: "FREE_DELIVERY", percent: null })).toEqual({
      active: true,
      everyN: 4,
      reward: { type: "FREE_DELIVERY" },
    });
  });

  it("gives no reward for a percent program without a percent", () => {
    const program = toLoyaltyProgram({ ...row, percent: null });
    expect(program?.active).toBe(false);
    expect(getNextOrderReward(program, orders(1, 2, 3))).toBeNull();
  });
});
