import type { Metadata } from "next";
import { EmptyState } from "@/components/panel/states";

export const metadata: Metadata = { title: "الرئيسية" };

/** Holds the place of DashHome, which needs orders (stage 3). */
export default function StoreHomePage() {
  return (
    <main className="flex flex-1 items-center justify-center">
      <EmptyState icon="store" title="محلك جاهز" text="الطلبات الجديدة رح تبيّن هون." />
    </main>
  );
}
