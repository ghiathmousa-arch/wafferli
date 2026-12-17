import { redirect } from "next/navigation";
import { StoreBlocked } from "@/components/store/blocked";
import { StoreShell } from "@/components/store/shell";
import { gateOf } from "@/lib/store/gate";
import { loadPanelStore, requireStoreOwner } from "@/server/store/panel-store";

/** Decides what a signed-in owner sees: registration, setup, a waiting page or the panel. */
export default async function StorePanelLayout({ children }: LayoutProps<"/store">) {
  const user = await requireStoreOwner();
  const store = await loadPanelStore(user.id);
  if (!store) redirect("/store/register");
  const gate = gateOf(store);
  if (gate) return <StoreBlocked gate={gate} />;
  if (store.status === "PENDING") redirect("/store/setup");
  return <StoreShell initialStore={store}>{children}</StoreShell>;
}
