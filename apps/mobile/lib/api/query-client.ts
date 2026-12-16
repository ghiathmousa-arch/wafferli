import { QueryClient } from "@tanstack/react-query";
import { ApiRequestError } from "./client";

const MAX_RETRIES = 2;

/** Reads are retried twice, but only when trying again can help. */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= MAX_RETRIES) return false;
  return !(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry },
    // Never automatic: an order must not be sent twice.
    mutations: { retry: false },
  },
});
