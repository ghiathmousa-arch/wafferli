import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StoreSent } from "@/components/store/setup/sent";
import { gateOf } from "@/lib/store/gate";
import { loadPanelStore, requireStoreOwner } from "@/server/store/panel-store";

export const metadata: Metadata = { title: "طلبك قيد المراجعة" };

export default async function StoreSentPage() {
  const user = await requireStoreOwner();
  const store = await loadPanelStore(user.id);
  // Approved since, sent back for a change, or never sent: the panel knows where to go.
  if (!store || gateOf(store)?.kind !== "review") redirect("/store");
  return <StoreSent />;
}
