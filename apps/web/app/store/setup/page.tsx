import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResumeSetup } from "@/components/store/setup/resume";
import { loadDraftStore } from "./draft-store";

export const metadata: Metadata = { title: "إعداد المحل" };

export default async function StoreSetupPage() {
  const store = await loadDraftStore();
  if (store.missingSteps.includes("HOURS")) redirect("/store/setup/1");
  return <ResumeSetup store={store} />;
}
