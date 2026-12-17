import type { Metadata } from "next";
import { ApprovalsPage } from "@/components/admin/approvals";

export const metadata: Metadata = { title: "طلبات بانتظار الموافقة" };

export default function Page() {
  return <ApprovalsPage />;
}
