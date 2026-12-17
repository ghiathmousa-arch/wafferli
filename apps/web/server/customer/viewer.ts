import { getPrisma } from "@wafferli/db";
import type { LoyaltyView } from "@wafferli/shared";
import type { NextRequest } from "next/server";
import { requireAuth, type Auth } from "@/server/auth/guards";
import { customerLoyalty } from "./loyalty";

/**
 * Browsing is open to everybody. The app sends its token anyway, and then the
 * answer also says what concerns this customer (follow, loyalty). Only a Bearer
 * token counts here; the panels' cookies are ignored. A token that does not
 * work answers 401 as everywhere else, so the app refreshes it.
 */
export async function optionalCustomer(request: NextRequest): Promise<Auth | null> {
  if (!request.headers.get("authorization")) return null;
  const auth = await requireAuth(request, ["CUSTOMER", "STORE_OWNER", "ADMIN"]);
  return auth.role === "CUSTOMER" && !auth.viaCookie ? auth : null;
}

export async function followedStoreIds(
  customerId: string,
  brandIds: readonly string[],
): Promise<Set<string>> {
  if (brandIds.length === 0) return new Set();
  const rows = await getPrisma().follow.findMany({
    where: { customerId, brandId: { in: [...brandIds] } },
    select: { brandId: true },
  });
  return new Set(rows.map((row) => row.brandId));
}

export async function viewerOfStore(
  customerId: string,
  brandId: string,
): Promise<{ following: boolean; loyalty: LoyaltyView | null }> {
  const [followed, loyalty] = await Promise.all([
    followedStoreIds(customerId, [brandId]),
    customerLoyalty(customerId, brandId),
  ]);
  return { following: followed.has(brandId), loyalty };
}
