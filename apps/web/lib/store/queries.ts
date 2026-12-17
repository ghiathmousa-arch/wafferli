"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/panel/toast";
import { api, type Json } from "@/lib/api/client";
import type { getStoreSettings } from "@/server/store/settings";

export type StoreSettings = Json<Awaited<ReturnType<typeof getStoreSettings>>>;

export const storeKeys = {
  all: ["store"],
  settings: ["store", "settings"],
  offers: ["store", "offers"],
  dashboard: ["store", "dashboard"],
  groups: ["store", "option-groups"],
} as const;

/** The panel's frame loads it on the server, so pages always have it. */
export function useStoreSettings(initialData?: StoreSettings): StoreSettings {
  const { data } = useQuery({
    queryKey: storeKeys.settings,
    queryFn: ({ signal }) => api<StoreSettings>("/store/settings", { signal }),
    initialData,
    // The hours decide when the store opens by itself.
    refetchInterval: 60_000,
  });
  if (!data) throw new Error("useStoreSettings is used outside the store panel");
  return data;
}

/** Saves a part of the store; every route answers with the whole of it. */
export function useSaveStore<T>(path: string, method: "POST" | "PUT" | "PATCH") {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: T) => api<StoreSettings>(path, { method, body }),
    onSuccess: (store) => client.setQueryData(storeKeys.settings, store),
  });
}

export function useOpenSwitch() {
  const save = useSaveStore<{ open: boolean }>("/store/open-state", "PUT");
  const toast = useToast();
  return {
    pending: save.isPending,
    toggle: (store: StoreSettings) => {
      if (store.openState === "OUTSIDE_HOURS") {
        return toast.done("برا ساعات العمل هلأ. عدّل ساعات عملك إذا بدك تفتح.");
      }
      if (store.openState === "STORE_INACTIVE") return toast.done("المحل مو فعّال هلأ");
      save.mutate({ open: store.openState !== "OPEN" }, { onError: toast.failed });
    },
  };
}
