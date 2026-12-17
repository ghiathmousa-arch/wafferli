"use client";

import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";

export const PAYMENTS = ["CASH", "SYRIATEL_CASH", "MTN_CASH", "SHAM_CASH"] as const;
export type Payment = (typeof PAYMENTS)[number];

const draftSchema = z.object({
  /** "Pickup only" is also what a new store starts with, so the server cannot tell them apart. */
  deliveryChosen: z.boolean().catch(false),
  payments: z.array(z.enum(PAYMENTS)).catch(["CASH"]),
  loyalty: z
    .object({
      active: z.boolean(),
      everyN: z.int().min(2).max(10),
      reward: z.enum(["PERCENT", "FREE_DELIVERY"]),
      percent: z.int().min(0).max(99).nullable(),
      maxDiscount: z.int().min(0).nullable(),
    })
    .catch({ active: false, everyN: 3, reward: "PERCENT", percent: 20, maxDiscount: 150 }),
});
export type SetupDraft = z.output<typeof draftSchema>;

// Also the only copy when the browser blocks storage.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function read(key: string): string | null {
  const known = memory.get(key);
  if (known !== undefined) return known;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse(text: string | null): SetupDraft {
  let json: unknown = null;
  try {
    json = JSON.parse(text ?? "{}");
  } catch {
    // Not ours, or cut off: start again.
  }
  return draftSchema.parse(json && typeof json === "object" ? json : {});
}

/**
 * What the API has no place for yet (docs/REQUESTS.md): payment methods and the
 * loyalty program. Kept on this device so that nothing the owner chose is lost.
 */
export function useSetupDraft(storeId: string) {
  const key = `wf_setup_${storeId}`;
  const text = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const draft = useMemo(() => parse(text), [text]);
  function update(changes: Partial<SetupDraft>) {
    const next = JSON.stringify({ ...parse(read(key)), ...changes });
    memory.set(key, next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // Still in memory until the page is closed.
    }
    listeners.forEach((listener) => listener());
  }
  return { draft, update };
}
