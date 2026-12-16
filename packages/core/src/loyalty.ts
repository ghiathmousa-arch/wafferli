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
