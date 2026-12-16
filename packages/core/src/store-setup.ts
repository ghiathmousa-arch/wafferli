import type { BrandStatus, DayHours } from "./open-hours";

export type SetupStep = "HOURS" | "DELIVERY_ZONES" | "POLICY";

/** What is still missing before a store may ask an admin for approval. */
export function missingSetupSteps(store: {
  hours: readonly Pick<DayHours, "isClosed">[];
  deliveryMode: "ALL_DAMASCUS" | "ZONES" | "PICKUP_ONLY";
  zoneCount: number;
  policyText: string | null;
}): SetupStep[] {
  const missing: SetupStep[] = [];
  if (store.hours.every((day) => day.isClosed)) missing.push("HOURS");
  if (store.deliveryMode === "ZONES" && store.zoneCount === 0) missing.push("DELIVERY_ZONES");
  if (!store.policyText?.trim()) missing.push("POLICY");
  return missing;
}

/** Closed and suspended stores can look, but an admin has to act before they change anything. */
export function canStoreEdit(status: BrandStatus): boolean {
  return status !== "CLOSED" && status !== "SUSPENDED";
}

/**
 * Name and category are what the admin approves, so a store may change them
 * only while its application is still a draft.
 */
export function canEditIdentity(store: { status: BrandStatus; submittedAt: Date | null }): boolean {
  return store.status === "PENDING" && store.submittedAt === null;
}
