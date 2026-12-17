import "server-only";
import type { AuthUser } from "@wafferli/shared";
import { redirect } from "next/navigation";
import { getPanelUser } from "@/server/auth/panel-session";
import type { StoreSettings } from "@/lib/store/queries";
import { findStore } from "./current-store";
import { getStoreSettings } from "./settings";

/** The signed-in owner, or a redirect. `allowTemporaryPassword` is for the page that changes it. */
export async function requireStoreOwner(allowTemporaryPassword = false): Promise<AuthUser> {
  const user = await getPanelUser("STORE_OWNER");
  if (!user) redirect("/store/login");
  if (user.mustChangePassword && !allowTemporaryPassword) redirect("/store/change-password");
  return user;
}

/** The owner's store as the API would send it, or null when there is none yet. */
export async function loadPanelStore(userId: string): Promise<StoreSettings | null> {
  const store = await findStore(userId);
  if (!store) return null;
  return JSON.parse(JSON.stringify(await getStoreSettings(store))) as StoreSettings;
}
