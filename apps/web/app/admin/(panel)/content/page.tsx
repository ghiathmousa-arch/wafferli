import type { Metadata } from "next";
import { CategoriesPage } from "@/components/admin/categories";

export const metadata: Metadata = { title: "التصنيفات" };

export default function Page() {
  return <CategoriesPage />;
}
