import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DeliveryStep } from "@/components/store/setup/delivery-step";
import { HoursStep } from "@/components/store/setup/hours-step";
import { PolicyStep } from "@/components/store/setup/policy-step";
import { loadDraftStore } from "../draft-store";

const STEPS = { "1": HoursStep, "2": DeliveryStep, "3": PolicyStep };
const isStep = (step: string): step is keyof typeof STEPS => Object.hasOwn(STEPS, step);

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
  const Step = STEPS[step];
  return <Step initialStore={store} />;
}
