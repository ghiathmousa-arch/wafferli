"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import type { AdminArea, AdminCategory, AdminInvite, AdminSummary } from "@wafferli/shared";
import { api, apiPage, type Json, type RequestOptions } from "@/lib/api/client";
import type { listOffersToReview } from "@/server/admin/offer-review";
import type { getStore, listStores } from "@/server/admin/stores";

export type StoreRow = Json<Awaited<ReturnType<typeof listStores>>["items"][number]>;
export type StoreProfile = Json<Awaited<ReturnType<typeof getStore>>>;
export type ReviewOffer = Json<Awaited<ReturnType<typeof listOffersToReview>>["offers"][number]>;
export type { AdminArea, AdminCategory, AdminInvite, AdminSummary };

/** Everything under "admin" may depend on everything else: a decision changes lists and badges. */
const ROOT = "admin";

const usePanelQuery = <T>(path: string, options: { refetchInterval?: number } = {}) =>
  useQuery({
    queryKey: [ROOT, path],
    queryFn: ({ signal }) => api<T>(path, { signal }),
    ...options,
  });

export const useSummary = () =>
  usePanelQuery<AdminSummary>("/admin/summary", { refetchInterval: 60_000 });
export const useCategories = () => usePanelQuery<AdminCategory[]>("/admin/categories");
export const useAreas = () => usePanelQuery<AdminArea[]>("/admin/areas");
export const useStore = (id: string) => usePanelQuery<StoreProfile>(`/admin/stores/${id}`);

/** A list that comes in pages. `rows` is all that was loaded so far. */
function usePages<T>(path: string, query: RequestOptions["query"], limit: number) {
  const result = useInfiniteQuery({
    queryKey: [ROOT, path, query] satisfies QueryKey,
    queryFn: ({ pageParam, signal }) =>
      apiPage<T[]>(path, { query: { ...query, limit, cursor: pageParam }, signal }),
    initialPageParam: null as string | null,
    getNextPageParam: ({ meta }) => (meta as { nextCursor: string | null }).nextCursor,
  });
  return { ...result, rows: result.data?.pages.flatMap(({ data }) => data) };
}

export const useInvites = (status: AdminInvite["status"] | undefined) =>
  usePages<AdminInvite>("/admin/invites", { status }, 20);
export const useStores = (filter: {
  status?: string | undefined;
  categoryId?: string | undefined;
  q?: string | undefined;
}) => usePages<StoreRow>("/admin/stores", filter, 20);
export const useWaitingStores = () => usePages<StoreRow>("/admin/stores", { waiting: true }, 20);
export const useReviewQueue = (type: "new" | "edit") =>
  usePages<ReviewOffer>("/admin/offers/review", { type }, 50);

interface Callbacks<TOutput> {
  onSuccess?: (output: TOutput) => void;
  onError?: (error: unknown) => void;
  onSettled?: () => void;
}

/**
 * Sends one change, then loads again whatever is on screen. The callbacks run
 * after that, even when the row that sent it has left the list meanwhile: the
 * ones of TanStack's own `mutate` would then be skipped, and their message lost.
 */
export function useAdminAction<TInput, TOutput = unknown>(
  request: (input: TInput) => { path: string } & RequestOptions,
) {
  const client = useQueryClient();
  const { mutateAsync, isPending, variables } = useMutation({
    mutationFn: (input: TInput) => {
      const { path, ...options } = request(input);
      return api<TOutput>(path, options);
    },
    // Also after a failure: "changed since you opened it" means the screen is old.
    onSettled: () => client.invalidateQueries({ queryKey: [ROOT] }),
  });
  const mutate = (input: TInput, { onSuccess, onError, onSettled }: Callbacks<TOutput> = {}) =>
    void mutateAsync(input).then(onSuccess, onError).finally(onSettled);
  return { mutate, isPending, variables };
}
