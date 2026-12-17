import type { Metadata } from "next";
import { StoresPage } from "@/components/admin/stores";

export const metadata: Metadata = { title: "المحلات" };

export default async function Page({ searchParams }: PageProps<"/admin/stores">) {
  const { q } = await searchParams;
  const search = typeof q === "string" ? q : "";
  // The key starts the page again when the search on top of it changes the address.
  return <StoresPage key={search} search={search} />;
}
