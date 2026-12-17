"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { listenToSession, mayHaveSession, renewSession } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { PANELS, type PanelName } from "@/lib/auth/panels";
import { ToastProvider } from "./toast";

const RENEW_EVERY_MS = 10 * 60_000;

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        // Only what may work a second time: no answer, or a fault of the server.
        retry: (failures, error) =>
          failures < 2 &&
          error instanceof ApiRequestError &&
          (error.status === 0 || error.status >= 500),
      },
    },
  });

/** Everything the pages of one panel share. */
export function PanelProviders({ panel, children }: { panel: PanelName; children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  const { login, password } = PANELS[panel];

  useEffect(
    () =>
      listenToSession((event) => {
        const { pathname, search } = window.location;
        if (pathname === login || pathname === password) return;
        // A full page load also forgets everything that was on screen.
        window.location.assign(
          event === "password-change"
            ? password
            : `${login}?${new URLSearchParams({ next: pathname + search })}`,
        );
      }),
    [login, password],
  );

  // Renewed a little early while the panel is open, so that links never pass by the login page.
  useEffect(() => {
    let last = Date.now();
    const renew = () => {
      if (document.hidden || !mayHaveSession() || Date.now() - last < RENEW_EVERY_MS) return;
      last = Date.now();
      renewSession().catch(() => undefined); // the next request tries again
    };
    const timer = setInterval(renew, 60_000);
    document.addEventListener("visibilitychange", renew);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", renew);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
