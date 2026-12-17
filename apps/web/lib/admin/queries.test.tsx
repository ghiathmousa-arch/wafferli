// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useAdminAction } from "./queries";

afterEach(() => vi.unstubAllGlobals());

it("still reports the result when the row that sent it has left the list", async () => {
  let answer: (response: Response) => void = () => undefined;
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))),
  );
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const onSuccess = vi.fn();
  const { result, unmount } = renderHook(
    () => useAdminAction<string>((id) => ({ path: `/admin/stores/${id}/review`, method: "POST" })),
    { wrapper },
  );
  act(() => result.current.mutate("s1", { onSuccess }));
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  unmount();
  answer(Response.json({ data: null, meta: {} }));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
});
