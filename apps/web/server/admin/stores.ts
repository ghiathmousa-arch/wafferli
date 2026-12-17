import { getOpenState, normalizeArabic } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import {
  toAsciiDigits,
  type adminStoresQuerySchema,
  type reviewStoreSchema,
} from "@wafferli/shared";
import type { z } from "zod";
import { foundOrThrow } from "@/server/auth/ownership";
import { ApiError } from "@/server/http/api-error";
import { keysetPage } from "@/server/http/paging";
import { writeAudit } from "./audit";

const summary = {
  id: true,
  name: true,
  logoUrl: true,
  status: true,
  trusted: true,
  submittedAt: true,
  createdAt: true,
  category: { select: { id: true, name: true } },
} satisfies Prisma.BrandSelect;

const openHours = {
  orderBy: { weekday: "asc" },
  select: { weekday: true, opensAt: true, closesAt: true, isClosed: true },
} satisfies Prisma.Branch$hoursArgs;

const row = {
  ...summary,
  branches: {
    where: { deletedAt: null },
    take: 1,
    select: { area: { select: { name: true } }, manualClosedAt: true, hours: openHours },
  },
} satisfies Prisma.BrandSelect;

/** A store has one branch for now. */
function toRow({ branches, ...store }: Prisma.BrandGetPayload<{ select: typeof row }>) {
  const branch = branches[0];
  return {
    ...store,
    area: branch?.area.name ?? null,
    openState: getOpenState({
      brandStatus: store.status,
      hours: branch?.hours ?? [],
      manualClosedAt: branch?.manualClosedAt ?? null,
      now: new Date(),
    }),
  };
}

/** By name, or by the phone of the store or of its owner. */
function whereMatches(q: string): Prisma.BrandWhereInput {
  const digits = toAsciiDigits(q).replace(/\D/g, "");
  const phone = { contains: digits };
  return {
    OR: [
      { nameNormalized: { contains: normalizeArabic(q) } },
      ...(digits.length >= 3
        ? [{ branches: { some: { phone } } }, { members: { some: { user: { phone } } } }]
        : []),
    ],
  };
}

/** An application is waiting from the moment the store submits it until an admin decides. */
export const WAITING_STORE = {
  status: "PENDING",
  submittedAt: { not: null },
} satisfies Prisma.BrandWhereInput;

export async function listStores(query: z.output<typeof adminStoresQuerySchema>) {
  const { status, categoryId, q } = query;
  const prisma = getPrisma();
  // Applications come first in, first out. Everything else shows the newest first.
  if (query.waiting) {
    const page = keysetPage("submittedAt", "asc", query);
    const where = { AND: [{ deletedAt: null }, WAITING_STORE, page.where] };
    const { items, meta } = page.split(
      await prisma.brand.findMany({ where, ...page.args, select: row }),
    );
    return { items: items.map(toRow), meta };
  }
  const page = keysetPage("createdAt", "desc", query);
  const where = {
    AND: [{ deletedAt: null, status, categoryId }, q ? whereMatches(q) : {}, page.where],
  };
  const { items, meta } = page.split(
    await prisma.brand.findMany({ where, ...page.args, select: row }),
  );
  return { items: items.map(toRow), meta };
}

export async function getStore(id: string) {
  const store = await getPrisma().brand.findFirst({
    where: { id, deletedAt: null },
    select: {
      ...summary,
      policyText: true,
      reviewNote: true,
      acceptedPayments: true,
      members: {
        select: {
          role: true,
          user: {
            select: {
              id: true,
              firstName: true,
              phone: true,
              inviteUsed: { select: { createdBy: { select: { firstName: true } } } },
            },
          },
        },
      },
      _count: { select: { offers: { where: { deletedAt: null } } } },
      branches: {
        where: { deletedAt: null },
        select: {
          id: true,
          address: true,
          phone: true,
          area: { select: { id: true, name: true } },
          deliveryMode: true,
          flatDeliveryFee: true,
          minOrder: true,
          deliveryPaused: true,
          manualClosedAt: true,
          hours: openHours,
          zones: {
            orderBy: { area: { sortOrder: "asc" } },
            select: { fee: true, area: { select: { id: true, name: true } } },
          },
        },
      },
    },
  });
  const { _count, ...found } = foundOrThrow(store);
  const branch = found.branches[0];
  return {
    ...found,
    offerCount: _count.offers,
    openState: getOpenState({
      brandStatus: found.status,
      hours: branch?.hours ?? [],
      manualClosedAt: branch?.manualClosedAt ?? null,
      now: new Date(),
    }),
  };
}

/** Affects what the store sends from now on; offers already waiting stay in the queue. */
export async function setTrusted(adminId: string, id: string, trusted: boolean): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    const { count } = await tx.brand.updateMany({
      where: { id, deletedAt: null, trusted: !trusted },
      data: { trusted },
    });
    if (count === 0) {
      foundOrThrow(await tx.brand.findFirst({ where: { id, deletedAt: null } }));
      return; // it already was
    }
    await writeAudit(tx, {
      adminId,
      action: trusted ? "store.trust" : "store.untrust",
      targetType: "Brand",
      targetId: id,
    });
  });
}

const OUTCOME = {
  APPROVE: { action: "store.approve", data: { status: "ACTIVE" } },
  // Back to the store as a draft: it edits and submits again.
  REQUEST_CHANGES: { action: "store.request_changes", data: { submittedAt: null } },
  REJECT: { action: "store.reject", data: { status: "CLOSED" } },
} as const satisfies Record<string, { action: string; data: Prisma.BrandUpdateManyMutationInput }>;

export async function reviewStore(
  adminId: string,
  id: string,
  input: z.output<typeof reviewStoreSchema>,
): Promise<void> {
  const { action, data } = OUTCOME[input.decision];
  const note = input.decision === "APPROVE" ? null : input.note;
  await getPrisma().$transaction(async (tx) => {
    // Conditional: two admins cannot decide differently at the same moment.
    const { count } = await tx.brand.updateMany({
      where: { id, deletedAt: null, ...WAITING_STORE },
      data: { ...data, reviewNote: note },
    });
    if (count === 0) {
      foundOrThrow(await tx.brand.findFirst({ where: { id, deletedAt: null } }));
      throw new ApiError("CONFLICT");
    }
    await writeAudit(tx, {
      adminId,
      action,
      targetType: "Brand",
      targetId: id,
      ...(note ? { meta: { note } } : {}),
    });
  });
}
