import type { Metadata } from "next";
import { AreasPage } from "@/components/admin/areas";

export const metadata: Metadata = { title: "المناطق" };

export default function Page() {
  return <AreasPage />;
}
