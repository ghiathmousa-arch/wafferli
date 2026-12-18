import { assertInteger } from "./assert";
import type { LoyaltyReward } from "./invoice";
import { isCancelledOrder, isSuccessfulOrder, type OrderStatus } from "./order-status";

export interface LoyaltyOrder {
  status: OrderStatus;
  createdAt: Date;
  /** When it became CONFIRMED (from OrderEvent); null if it never did. */
  confirmedAt: Date | null;
  hasOpenComplaint: boolean;
  usedReward: boolean;
}

export interface LoyaltyProgram {
  active: boolean;
  everyN: number;
  reward: LoyaltyReward;
}

/** A LoyaltyProgram row as stored, flat. */
export interface StoredLoyaltyProgram {
  active: boolean;
  everyN: number;
  rewardType: LoyaltyReward["type"];
  percent: number | null;
  maxDiscount: number | null;
}

/**
 * The stored row in the shape the order logic uses. An active PERCENT program
 * without a percent cannot be saved; if one shows up anyway it gives no reward.
 */
export function toLoyaltyProgram(row: StoredLoyaltyProgram | null): LoyaltyProgram | null {
  if (!row) return null;
  const { active, everyN } = row;
  if (row.rewardType === "FREE_DELIVERY")
    return { active, everyN, reward: { type: "FREE_DELIVERY" } };
  if (row.percent === null)
    return { active: false, everyN, reward: { type: "PERCENT", percent: 0, maxDiscount: null } };
  return {
    active,
    everyN,
    reward: { type: "PERCENT", percent: row.percent, maxDiscount: row.maxDiscount },
  };
}

/**
 * Successful orders since the last reward was used. A reward order that was
 * cancelled is ignored, which makes the reward available again.
 *
 * Counting by confirmation time (not creation time) keeps an order that was
 * still in progress when the reward was used: it counts towards the next one.
 *
 * @param orders one customer's orders at one store
 */
export function countLoyaltyOrders(orders: readonly LoyaltyOrder[]): number {
  const lastRewardAt = orders
    .filter((order) => order.usedReward && !isCancelledOrder(order.status))
    .reduce((latest, order) => Math.max(latest, order.createdAt.getTime()), -Infinity);

  return orders.filter(
    (order) =>
      !order.usedReward &&
      isSuccessfulOrder(order) &&
      order.confirmedAt !== null &&
      order.confirmedAt.getTime() > lastRewardAt,
  ).length;
}

/** The reward the next order gets automatically, or null. */
export function getNextOrderReward(
  program: LoyaltyProgram | null,
  orders: readonly LoyaltyOrder[],
): LoyaltyReward | null {
  if (!program?.active) return null;
  assertInteger(program.everyN, "everyN", 1);
  return countLoyaltyOrders(orders) >= program.everyN - 1 ? program.reward : null;
}

export interface LoyaltyProgress {
  everyN: number;
  reward: LoyaltyReward;
  /** Successful orders that count towards the next reward. */
  count: number;
  /** Which order in the cycle the next one is: 1 ... everyN. */
  nextOrderNumber: number;
  /** Orders still to receive before the one that gets the reward; 0 = the next order gets it. */
  ordersBeforeReward: number;
  /** The next order gets the reward automatically. */
  nextOrderRewarded: boolean;
}

/**
 * Where a customer stands at one store, for "باقي طلب واحد على خصم 20%" and
 * "هالطلب رقم 3". Null when the store has no active program.
 */
export function getLoyaltyProgress(
  program: LoyaltyProgram | null,
  orders: readonly LoyaltyOrder[],
): LoyaltyProgress | null {
  if (!program?.active) return null;
  assertInteger(program.everyN, "everyN", 1);
  const count = Math.min(countLoyaltyOrders(orders), program.everyN - 1);
  return {
    everyN: program.everyN,
    reward: program.reward,
    count,
    nextOrderNumber: count + 1,
    ordersBeforeReward: program.everyN - 1 - count,
    nextOrderRewarded: count >= program.everyN - 1,
  };
}
