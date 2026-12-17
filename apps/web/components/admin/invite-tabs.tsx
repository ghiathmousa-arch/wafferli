"use client";

import { useSummary } from "@/lib/admin/queries";
import { Tabs } from "./parts";

export function InviteTabs({ current }: { current: "/admin/invites" | "/admin/invites/pending" }) {
  const { data } = useSummary();
  return (
    <Tabs
      label="أقسام الانضمام"
      current={current}
      tabs={[
        { label: "روابط الدعوة", href: "/admin/invites" },
        {
          label: `طلبات بانتظار الموافقة${data ? ` (${data.applications.count})` : ""}`,
          href: "/admin/invites/pending",
        },
      ]}
    />
  );
}
