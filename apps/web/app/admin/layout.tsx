import type { Metadata, Viewport } from "next";
import { PanelProviders } from "@/components/panel/providers";

export const metadata: Metadata = {
  title: { default: "لوحة الإدارة · وفرلي", template: "%s · إدارة وفرلي" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#1e0a45" };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <PanelProviders panel="admin">
      <div className="flex flex-1 flex-col leading-[normal]">{children}</div>
    </PanelProviders>
  );
}
