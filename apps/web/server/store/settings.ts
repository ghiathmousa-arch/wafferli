import { canEditIdentity, getOpenState, missingSetupSteps, normalizeArabic } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import type {
  createStoreSchema,
  deliverySchema,
  hoursSchema,
  updateStoreSchema,
} from "@wafferli/shared";
import type { z } from "zod";
import { ApiError, invalidField } from "@/server/http/api-error";
import { alertAdmin } from "@/server/notify/telegram";
import { assertOwnImage } from "@/server/uploads/cloudinary";
import type { CurrentStore } from "./current-store";

type Tx = Prisma.TransactionClient;

async function assertCategory(tx: Tx, id: string): Promise<void> {
  const category = await tx.category.findFirst({ where: { id, active: true } });
  if (!category) throw invalidField("categoryId", "اختار تصنيف من القائمة");
}

async function assertAreas(tx: Tx, ids: string[], field: string): Promise<void> {
  const known = await tx.area.count({ where: { id: { in: ids }, active: true } });
  if (known !== ids.length) throw invalidField(field, "اختار منطقة من القائمة");
}

/**
 * Starts as a draft with pickup only: delivery has to be a choice, or a store
 * that skipped the step would deliver everywhere for free.
 */
export async function createStore(
  userId: string,
  input: z.output<typeof createStoreSchema>,
): Promise<void> {
  const { name, categoryId, ...branch } = input;
  await getPrisma().$transaction(async (tx) => {
    // One store per owner: the lock makes two simultaneous requests queue up.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const existing = await tx.storeMember.findFirst({
      where: { userId, brand: { deletedAt: null } },
    });
    if (existing) throw new ApiError("STORE_ALREADY_EXISTS");
    await assertCategory(tx, categoryId);
    await assertAreas(tx, [branch.areaId], "areaId");
    await tx.brand.create({
      data: {
        name,
        nameNormalized: normalizeArabic(name),
        categoryId,
        members: { create: { userId } },
        branches: { create: { ...branch, deliveryMode: "PICKUP_ONLY" } },
      },
    });
  });
}

export async function getStoreSettings(store: Omit<CurrentStore, "auth">) {
  const { brand, branch } = store;
  const [category, area, hours, zones] = await Promise.all([
    getPrisma().category.findUniqueOrThrow({
      where: { id: brand.categoryId },
      select: { id: true, name: true },
    }),
    getPrisma().area.findUniqueOrThrow({
      where: { id: branch.areaId },
      select: { id: true, name: true },
    }),
    getPrisma().branchHours.findMany({
      where: { branchId: branch.id },
      orderBy: [{ weekday: "asc" }, { opensAt: "asc" }],
      select: { weekday: true, opensAt: true, closesAt: true, isClosed: true },
    }),
    getPrisma().branchDeliveryZone.findMany({
      where: { branchId: branch.id },
      orderBy: { area: { sortOrder: "asc" } },
      select: { fee: true, area: { select: { id: true, name: true } } },
    }),
  ]);
  return {
    id: brand.id,
    name: brand.name,
    logoUrl: brand.logoUrl,
    category,
    status: brand.status,
    submittedAt: brand.submittedAt,
    reviewNote: brand.reviewNote,
    canEditIdentity: canEditIdentity(brand),
    policyText: brand.policyText,
    acceptedPayments: brand.acceptedPayments,
    address: branch.address,
    area,
    phone: branch.phone,
    minOrder: branch.minOrder,
    deliveryMode: branch.deliveryMode,
    flatDeliveryFee: branch.flatDeliveryFee,
    deliveryPaused: branch.deliveryPaused,
    currency: branch.currency,
    openState: getOpenState({
      brandStatus: brand.status,
      hours,
      manualClosedAt: branch.manualClosedAt,
      now: new Date(),
    }),
    hours,
    zones,
    missingSteps: missingSetupSteps({
      hours,
      deliveryMode: branch.deliveryMode,
      zoneCount: zones.length,
      policyText: brand.policyText,
    }),
  };
}

export async function updateStore(
  { brand, branch }: CurrentStore,
  input: z.output<typeof updateStoreSchema>,
): Promise<void> {
  const { name, categoryId, policyText, logoUrl, acceptedPayments, ...branchInput } = input;
  if (logoUrl && logoUrl !== brand.logoUrl) assertOwnImage(logoUrl, brand.id);
  // The form may send every field back, so only real changes count.
  const identity = {
    ...(name !== undefined && name !== brand.name
      ? { name, nameNormalized: normalizeArabic(name) }
      : {}),
    ...(categoryId !== undefined && categoryId !== brand.categoryId ? { categoryId } : {}),
  };
  const changesIdentity = Object.keys(identity).length > 0;
  const { areaId } = branchInput;

  await getPrisma().$transaction(async (tx) => {
    if (identity.categoryId) await assertCategory(tx, identity.categoryId);
    if (areaId && areaId !== branch.areaId) await assertAreas(tx, [areaId], "areaId");
    if (changesIdentity) {
      // Checked by the update itself, in case the store is being submitted right now.
      const { count } = await tx.brand.updateMany({
        where: { id: brand.id, status: "PENDING", submittedAt: null },
        data: identity,
      });
      if (count === 0) throw new ApiError("STORE_NOT_EDITABLE");
    }
    if (policyText !== undefined || logoUrl !== undefined || acceptedPayments !== undefined) {
      await tx.brand.update({
        where: { id: brand.id },
        data: { policyText, logoUrl, acceptedPayments },
      });
    }
    await tx.branch.update({ where: { id: branch.id }, data: branchInput });
  });
}

export async function replaceHours(
  { branch }: CurrentStore,
  { days }: z.output<typeof hoursSchema>,
): Promise<void> {
  const branchId = branch.id;
  await getPrisma().$transaction(async (tx) => {
    await lockBranch(tx, branchId);
    await tx.branchHours.deleteMany({ where: { branchId } });
    await tx.branchHours.createMany({ data: days.map((day) => ({ branchId, ...day })) });
  });
}

/** Leaving zone delivery forgets the zones and their fees. */
export async function replaceDelivery(
  { branch }: CurrentStore,
  input: z.output<typeof deliverySchema>,
): Promise<void> {
  const branchId = branch.id;
  const zones = input.deliveryMode === "ZONES" ? input.zones : [];
  await getPrisma().$transaction(async (tx) => {
    await lockBranch(tx, branchId);
    const before = await tx.branchDeliveryZone.findMany({ where: { branchId } });
    // An area that an admin switched off may stay, but not be added.
    const kept = new Set(before.map(({ areaId }) => areaId));
    const added = zones.map(({ areaId }) => areaId).filter((id) => !kept.has(id));
    await assertAreas(tx, added, "zones");

    await tx.branchDeliveryZone.deleteMany({ where: { branchId } });
    await tx.branchDeliveryZone.createMany({
      data: zones.map(({ areaId, fee }) => ({ branchId, areaId, fee })),
    });
    await tx.branch.update({
      where: { id: branchId },
      data: {
        deliveryMode: input.deliveryMode,
        flatDeliveryFee: input.deliveryMode === "ALL_DAMASCUS" ? input.flatDeliveryFee : 0,
      },
    });
  });
}

/** Makes two saves of the same form run one after the other. */
async function lockBranch(tx: Tx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "Branch" WHERE "id" = ${id} FOR UPDATE`;
}

/** Only switches the store off or back on; it never opens it outside its hours. */
export async function setOpen({ branch }: CurrentStore, open: boolean): Promise<void> {
  await getPrisma().branch.update({
    where: { id: branch.id },
    data: { manualClosedAt: open ? null : new Date() },
  });
}

/** Asks the admins for approval. Sending twice changes nothing. */
export async function submitStore(store: CurrentStore): Promise<void> {
  const { id, name, status, submittedAt } = store.brand;
  if (status !== "PENDING") throw new ApiError("CONFLICT");
  if (submittedAt) return;
  const { missingSteps } = await getStoreSettings(store);
  if (missingSteps.length > 0) throw new ApiError("SETUP_INCOMPLETE", { missingSteps });
  const { count } = await getPrisma().brand.updateMany({
    where: { id, status: "PENDING", submittedAt: null },
    data: { submittedAt: new Date() },
  });
  if (count === 1) await alertAdmin(`محل جديد ناطر الموافقة: ${name}`);
}
