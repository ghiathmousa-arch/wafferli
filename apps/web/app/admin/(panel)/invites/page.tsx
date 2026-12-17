import type { Metadata } from "next";
import { InvitesPage } from "@/components/admin/invites";

export const metadata: Metadata = { title: "روابط الدعوة" };

export default async function Page({ searchParams }: PageProps<"/admin/invites">) {
  return <InvitesPage startNew={(await searchParams).new === "1"} />;
}
