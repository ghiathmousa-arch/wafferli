import { canStoreEdit } from "@wafferli/core";
import { getPrisma, type Brand, type Branch } from "@wafferli/db";
import type { NextRequest } from "next/server";
import { requireAuth, type Auth } from "@/server/auth/guards";
import { ApiError } from "@/server/http/api-error";

export interface CurrentStore {
  auth: Auth;
  brand: Brand;
  /** Every store has one branch for now; the tables already allow more. */
  branch: Branch;
}

/**
 * The store of the caller, found through StoreMember and never through an id
 * that the client sent. Filter everything under /store by `brand.id` from here.
 * Requests that change something are refused while the store is closed or suspended.
 */
export async function requireStore(request: NextRequest): Promise<CurrentStore> {
  const auth = await requireAuth(request, ["STORE_OWNER"]);
  const store = await findStore(auth.userId);
  if (!store) throw new ApiError("STORE_NOT_SET_UP");
  if (request.method !== "GET" && !canStoreEdit(store.brand.status)) {
    throw new ApiError("STORE_NOT_EDITABLE");
  }
  return { auth, ...store };
}

/** Without a role check: for callers that already know who this is. */
export async function findStore(userId: string): Promise<Omit<CurrentStore, "auth"> | null> {
  const found = await getPrisma().brand.findFirst({
    where: { deletedAt: null, members: { some: { userId } } },
    orderBy: { createdAt: "asc" },
    include: { branches: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, take: 1 } },
  });
  const branch = found?.branches[0];
  return found && branch ? { brand: found, branch } : null;
}
