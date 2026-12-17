import type { Metadata } from "next";
import { StoreProfilePage } from "@/components/admin/store-profile";

export const metadata: Metadata = { title: "ملف المحل" };

export default async function Page({ params }: PageProps<"/admin/stores/[id]">) {
  return <StoreProfilePage id={(await params).id} />;
}
