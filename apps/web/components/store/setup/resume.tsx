"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { CardBones } from "@/components/panel/states";
import type { StoreSettings } from "@/lib/store/queries";
import { useSetupDraft } from "./draft";
import { setupStep } from "./frame";

/** Back to the first step that is not done. Only this device knows whether pickup was a choice. */
export function ResumeSetup({ store }: { store: StoreSettings }) {
  const { draft } = useSetupDraft(store.id);
  const router = useRouter();
  const delivered =
    draft.deliveryChosen || store.deliveryMode !== "PICKUP_ONLY" || store.policyText !== null;
  useEffect(() => {
    router.replace(setupStep(delivered ? 3 : 2));
  }, [router, delivered]);
  return (
    <div className="mx-auto w-full max-w-[720px] p-4">
      <CardBones picture={false} />
    </div>
  );
}
