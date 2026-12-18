import { openStatus, type OpenStatus } from "@wafferli/core";
import { getPrisma } from "@wafferli/db";
import type { DeliveryView, OpenView } from "@wafferli/shared";
import { visibleBrandWhere } from "./visibility";

/** Everything about a store that cards and pages need, loaded once per request. */
export interface StoreContext {
  id: string;
  name: string;
  logoUrl: string | null;
  status: Parameters<typeof openStatus>[0]["brandStatus"];
  categoryId: string;
  categoryName: string;
  policyText: string | null;
  acceptedPayments: string[];
  branch: {
    id: string;
    address: string;
    phone: string;
    areaId: string;
    areaName: string;
    hours: { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }[];
  };
  delivery: DeliveryView;
  open: OpenStatus;
}

/**
 * Visible stores by id, each with its first branch. Stores without a branch are
 * left out: they never finished setting up.
 */
export async function loadStoreContexts(
  brandIds: readonly string[],
  now: Date,
): Promise<Map<string, StoreContext>> {
  const ids = [...new Set(brandIds)];
  if (ids.length === 0) return new Map();
  const brands = await getPrisma().brand.findMany({
    where: { id: { in: ids }, ...visibleBrandWhere },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      status: true,
      categoryId: true,
      policyText: true,
      acceptedPayments: true,
      category: { select: { name: true } },
      branches: {
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: {
          id: true,
          address: true,
          phone: true,
          areaId: true,
          deliveryMode: true,
          flatDeliveryFee: true,
          minOrder: true,
          deliveryPaused: true,
          manualClosedAt: true,
          area: { select: { name: true } },
          hours: {
            orderBy: [{ weekday: "asc" }, { opensAt: "asc" }],
            select: { weekday: true, opensAt: true, closesAt: true, isClosed: true },
          },
          zones: {
            orderBy: { area: { sortOrder: "asc" } },
            select: { fee: true, areaId: true, area: { select: { name: true } } },
          },
        },
      },
    },
  });

  const contexts = new Map<string, StoreContext>();
  for (const brand of brands) {
    const branch = brand.branches[0];
    if (!branch) continue;
    contexts.set(brand.id, {
      id: brand.id,
      name: brand.name,
      logoUrl: brand.logoUrl,
      status: brand.status,
      categoryId: brand.categoryId,
      categoryName: brand.category.name,
      policyText: brand.policyText,
      acceptedPayments: brand.acceptedPayments,
      branch: {
        id: branch.id,
        address: branch.address,
        phone: branch.phone,
        areaId: branch.areaId,
        areaName: branch.area.name,
        hours: branch.hours,
      },
      delivery: {
        mode: branch.deliveryMode,
        pickup: true,
        paused: branch.deliveryPaused,
        flatFee: branch.deliveryMode === "ALL_DAMASCUS" ? branch.flatDeliveryFee : null,
        zones:
          branch.deliveryMode === "ZONES"
            ? branch.zones.map((zone) => ({
                areaId: zone.areaId,
                areaName: zone.area.name,
                fee: zone.fee,
              }))
            : [],
        minOrder: branch.minOrder,
      },
      open: openStatus({
        brandStatus: brand.status,
        hours: branch.hours,
        manualClosedAt: branch.manualClosedAt,
        now,
      }),
    });
  }
  return contexts;
}

export const toOpenView = ({ isOpen, label, opensHint, closesAt }: OpenStatus): OpenView => ({
  isOpen,
  label,
  opensHint,
  closesAt,
});
