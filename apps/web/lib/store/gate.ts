import type { StoreSettings } from "./queries";

export interface StoreGate {
  kind: "review" | "blocked";
  note: string | null;
}

/** Why a store may not use its panel now, or null. The API refuses its changes as well. */
export function gateOf({
  status,
  submittedAt,
  reviewNote,
}: Pick<StoreSettings, "status" | "submittedAt" | "reviewNote">): StoreGate | null {
  if (status === "PENDING" && submittedAt) return { kind: "review", note: null };
  if (status === "CLOSED" || status === "SUSPENDED") return { kind: "blocked", note: reviewNote };
  return null;
}
