import type { Metadata, Viewport } from "next";
import { PanelProviders } from "@/components/panel/providers";

export const metadata: Metadata = {
  title: { default: "لوحة المحل · وفرلي", template: "%s · لوحة المحل" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#3b0f7a" };

export default function StoreLayout({ children }: LayoutProps<"/store">) {
  return (
    <PanelProviders panel="store">
      <div className="flex flex-1 flex-col leading-[normal]">{children}</div>
    </PanelProviders>
  );
}
