import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DeliveryStep } from "@/components/store/setup/delivery-step";
import { HoursStep } from "@/components/store/setup/hours-step";
import { PolicyStep } from "@/components/store/setup/policy-step";
import { getLoyalty } from "@/server/store/loyalty";
import { loadDraftStore } from "../draft-store";

/** Step 3 also needs the loyalty program, so it is drawn on its own. */
const STEPS = { "1": HoursStep, "2": DeliveryStep };
const isStep = (step: string): step is keyof typeof STEPS | "3" =>
  step === "3" || Object.hasOwn(STEPS, step);

export async function generateMetadata({
  params,
}: PageProps<"/store/setup/[step]">): Promise<Metadata> {
  return { title: `إعداد المحل · الخطوة ${(await params).step}` };
}

export default async function StoreSetupStepPage({ params }: PageProps<"/store/setup/[step]">) {
  const { step } = await params;
  if (!isStep(step)) notFound();
  const store = await loadDraftStore();
  if (step !== "1" && store.missingSteps.includes("HOURS")) redirect("/store/setup/1");
  if (step === "3") {
    return <PolicyStep initialStore={store} initialLoyalty={await getLoyalty(store.id)} />;
  }
  const Step = STEPS[step];
  return <Step initialStore={store} />;
}
