import type { Metadata } from "next";
import { OfferReviewPage } from "@/components/admin/offer-review";

export const metadata: Metadata = { title: "مراجعة العروض" };

export default async function Page({ searchParams }: PageProps<"/admin/offers">) {
  return <OfferReviewPage startWith={(await searchParams).type === "edit" ? "edit" : "new"} />;
}
