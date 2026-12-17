import "server-only";
import { redirect } from "next/navigation";
import { gateOf } from "@/lib/store/gate";
import type { StoreSettings } from "@/lib/store/queries";
import { loadPanelStore, requireStoreOwner } from "@/server/store/panel-store";

/** The store that is being set up. Every other owner is sent to the page they belong to. */
export async function loadDraftStore(): Promise<StoreSettings> {
  const user = await requireStoreOwner();
  const store = await loadPanelStore(user.id);
  if (!store) redirect("/store/register");
  if (gateOf(store)?.kind === "review") redirect("/store/setup/sent");
  if (store.status !== "PENDING") redirect("/store");
  return store;
}
