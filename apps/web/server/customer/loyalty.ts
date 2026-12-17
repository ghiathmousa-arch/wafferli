import { getLoyaltyProgress, type LoyaltyOrder, type LoyaltyProgram } from "@wafferli/core";
import { getPrisma, type LoyaltyProgram as ProgramRow, type Prisma } from "@wafferli/db";
import type { LoyaltyProgramView, LoyaltyView } from "@wafferli/shared";

type Db = Prisma.TransactionClient | ReturnType<typeof getPrisma>;

export function toProgram(row: ProgramRow | null): LoyaltyProgram | null {
  if (!row) return null;
  return {
    active: row.active,
    everyN: row.everyN,
    reward:
      row.rewardType === "PERCENT"
        ? { type: "PERCENT", percent: row.percent ?? 0, maxDiscount: row.maxDiscount }
        : { type: "FREE_DELIVERY" },
  };
}

export function toProgramView(row: ProgramRow | null): LoyaltyProgramView | null {
  if (!row?.active) return null;
  return {
    everyN: row.everyN,
    rewardType: row.rewardType,
    percent: row.rewardType === "PERCENT" ? row.percent : null,
    maxDiscount: row.rewardType === "PERCENT" ? row.maxDiscount : null,
  };
}

/**
 * One customer's orders at one store, as countLoyaltyOrders needs them. Nothing
 * is stored: confirmations come from OrderEvent and complaints from Complaint.
 */
export async function loadLoyaltyOrders(
  customerId: string,
  brandId: string,
  db: Db = getPrisma(),
): Promise<LoyaltyOrder[]> {
  const orders = await db.order.findMany({
    where: { customerId, brandId },
    select: {
      status: true,
      createdAt: true,
      loyaltyRewardType: true,
      events: {
        where: { toStatus: "CONFIRMED" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
      complaints: { where: { status: { not: "RESOLVED" } }, take: 1, select: { id: true } },
    },
  });
  return orders.map((order) => ({
    status: order.status,
    createdAt: order.createdAt,
    confirmedAt: order.events[0]?.createdAt ?? null,
    hasOpenComplaint: order.complaints.length > 0,
    usedReward: order.loyaltyRewardType !== null,
  }));
}

export function toLoyaltyView(
  program: ProgramRow | null,
  orders: readonly LoyaltyOrder[],
): LoyaltyView | null {
  const progress = getLoyaltyProgress(toProgram(program), orders);
  if (!progress || !program) return null;
  const view = toProgramView(program);
  if (!view) return null;
  const { count, nextOrderNumber, ordersBeforeReward, nextOrderRewarded } = progress;
  return { ...view, count, nextOrderNumber, ordersBeforeReward, nextOrderRewarded };
}

/** Where the customer stands at this store; null without an active program. */
export async function customerLoyalty(
  customerId: string,
  brandId: string,
): Promise<LoyaltyView | null> {
  const program = await getPrisma().loyaltyProgram.findUnique({ where: { brandId } });
  if (!program?.active) return null;
  return toLoyaltyView(program, await loadLoyaltyOrders(customerId, brandId));
}
