import { getPrisma } from "@wafferli/db";
import {
  BRAND_STATUSES,
  INVITE_STATUSES,
  type AdminSummary,
  type InviteStatus,
} from "@wafferli/shared";
import { whereInvite } from "./invites";
import { whereWaiting } from "./offer-review";
import { WAITING_STORE } from "./stores";

/** One request for the badges, the home page and the numbers on the filters. */
export async function getSummary(): Promise<AdminSummary> {
  const prisma = getPrisma();
  const now = new Date();
  const waiting = { deletedAt: null, ...WAITING_STORE };
  const [applications, first, newOffers, edits, stores, oldestNew, oldestEdit, statuses, invites] =
    await Promise.all([
      prisma.brand.count({ where: waiting }),
      prisma.brand.findMany({
        where: waiting,
        orderBy: { submittedAt: "asc" },
        take: 2,
        select: {
          id: true,
          name: true,
          submittedAt: true,
          category: { select: { name: true } },
          branches: {
            where: { deletedAt: null },
            take: 1,
            select: { area: { select: { name: true } } },
          },
        },
      }),
      prisma.offer.count({ where: whereWaiting("new") }),
      prisma.offer.count({ where: whereWaiting("edit") }),
      prisma.offer.groupBy({ by: ["brandId"], where: whereWaiting() }),
      prisma.offer.aggregate({ where: whereWaiting("new"), _min: { updatedAt: true } }),
      prisma.offer.aggregate({ where: whereWaiting("edit"), _min: { pendingAt: true } }),
      prisma.brand.groupBy({ by: ["status"], where: { deletedAt: null }, _count: true }),
      Promise.all(
        INVITE_STATUSES.map(async (status): Promise<[InviteStatus, number]> => [
          status,
          await prisma.invite.count({ where: whereInvite(status, now) }),
        ]),
      ),
    ]);

  const times = [oldestNew._min.updatedAt, oldestEdit._min.pendingAt]
    .filter((at) => at !== null)
    .sort((a, b) => a.getTime() - b.getTime());
  const countOf = new Map(statuses.map(({ status, _count }) => [status, _count]));
  return {
    applications: {
      count: applications,
      first: first.map(({ id, name, category, branches, submittedAt }) => ({
        id,
        name,
        category: category.name,
        area: branches[0]?.area.name ?? null,
        submittedAt: (submittedAt ?? now).toISOString(),
      })),
    },
    offers: {
      new: newOffers,
      edits,
      stores: stores.length,
      oldest: times[0]?.toISOString() ?? null,
    },
    stores: Object.fromEntries(
      BRAND_STATUSES.map((status) => [status, countOf.get(status) ?? 0]),
    ) as AdminSummary["stores"],
    invites: Object.fromEntries(invites) as AdminSummary["invites"],
  };
}
