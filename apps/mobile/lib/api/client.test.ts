import { ERRORS, type AuthTokens } from "@wafferli/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionActions } from "@/lib/auth/session";
import { ApiRequestError, createApiClient, type TokenStore } from "./client";
import { shouldRetry } from "./query-client";

const pair = (n: number): AuthTokens => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
});

type Handler = (path: string, init: RequestInit) => Promise<Response> | Response;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const failure = (code: keyof typeof ERRORS) =>
  json(ERRORS[code].status, { error: { code, message: ERRORS[code].message } });
const headersOf = (init: RequestInit) => init.headers as Record<string, string>;
const bearer = (init: RequestInit) => headersOf(init).Authorization?.replace("Bearer ", "");

function setup(initial: AuthTokens | null, handler: Handler) {
  let stored = initial;
  const tokens: TokenStore = {
    get: async () => stored,
    set: async (next) => void (stored = next),
    clear: async () => void (stored = null),
  };
  const fetch = vi.fn((url: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(handler(String(url).replace("http://api.test/api/v1", ""), init ?? {})),
  );
  const onUpdateRequired = vi.fn();
  const onSignedOut = vi.fn();
  const api = createApiClient({
    baseUrl: "http://api.test",
    appVersion: "1.2.3",
    deviceId: "device-1",
    tokens,
    onUpdateRequired,
    onSignedOut,
    fetch: fetch as typeof globalThis.fetch,
  });
  const calls = (path: string) =>
    fetch.mock.calls.filter(([url]) => String(url).endsWith(path)).length;
  return { api, tokens, fetch, calls, onUpdateRequired, onSignedOut };
}

/** Accepts only the newest access token, and each refresh token once, like the real API. */
function realisticServer(): Handler {
  let current = 2;
  const used = new Set<string>();
  return async (path, init) => {
    if (path !== "/auth/refresh") {
      return bearer(init) === `access-${current}`
        ? json(200, { data: path })
        : failure("SESSION_EXPIRED");
    }
    const { refreshToken } = JSON.parse(String(init.body)) as { refreshToken: string };
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (used.has(refreshToken)) return failure("SESSION_EXPIRED");
    used.add(refreshToken);
    current++;
    return json(200, { data: { user: {}, tokens: pair(current) } });
  };
}

describe("requests", () => {
  it("sends the version, the device, the session and the idempotency key", async () => {
    const { api, fetch } = setup(pair(1), () => json(200, { data: 1, meta: { nextCursor: "c" } }));
    const answer = await api.request("/me/orders", {
      method: "POST",
      body: { a: 1 },
      idempotencyKey: "key-1",
    });
    expect(answer).toEqual({ data: 1, meta: { nextCursor: "c" } });
    expect(fetch).toHaveBeenCalledWith(
      "http://api.test/api/v1/me/orders",
      expect.objectContaining({ method: "POST", body: '{"a":1}' }),
    );
    expect(headersOf(fetch.mock.calls[0]![1]!)).toMatchObject({
      "X-App-Version": "1.2.3",
      "X-Device-Id": "device-1",
      Authorization: "Bearer access-1",
      "Idempotency-Key": "key-1",
    });
  });

  it("turns an API error into its code and Arabic message", async () => {
    const { api } = setup(null, () => failure("STORE_CLOSED"));
    await expect(api.request("/x")).rejects.toMatchObject({
      code: "STORE_CLOSED",
      message: ERRORS.STORE_CLOSED.message,
      status: 409,
    });
  });

  it("survives answers that are not JSON and codes it does not know", async () => {
    const html = setup(null, () => new Response("<html>", { status: 502 }));
    await expect(html.api.request("/x")).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      status: 502,
    });
    const newer = setup(null, () => json(409, { error: { code: "BRAND_NEW", message: "رسالة" } }));
    await expect(newer.api.request("/x")).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      message: "رسالة",
    });
  });

  it("reports no connection", async () => {
    const { api } = setup(null, () => Promise.reject(new TypeError("Network request failed")));
    await expect(api.request("/x")).rejects.toMatchObject({ code: "NETWORK_ERROR", status: 0 });
  });

  describe("with fake timers", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it("gives up after 15 seconds", async () => {
      const { api } = setup(
        null,
        (_path, init) =>
          new Promise((_resolve, reject) =>
            init.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
          ),
      );
      const result = expect(api.request("/x")).rejects.toMatchObject({ code: "TIMEOUT" });
      await vi.advanceTimersByTimeAsync(15_000);
      await result;
    });
  });
});

describe("session renewal", () => {
  it("shares one refresh between requests that fail together, then repeats them", async () => {
    const { api, tokens, calls, onSignedOut } = setup(pair(1), realisticServer());
    const answers = await Promise.all(["/a", "/b", "/c"].map((path) => api.request(path)));
    expect(answers.map(({ data }) => data)).toEqual(["/a", "/b", "/c"]);
    expect(calls("/auth/refresh")).toBe(1);
    expect(await tokens.get()).toEqual(pair(3));
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("does not refresh again for a 401 that arrives after the renewal", async () => {
    const server = realisticServer();
    let releaseSlow = () => {};
    const slow = new Promise<void>((resolve) => (releaseSlow = resolve));
    const { api, calls } = setup(pair(1), async (path, init) => {
      const response = await server(path, init);
      if (path === "/slow" && bearer(init) === "access-1") await slow;
      return response;
    });
    const slowRequest = api.request("/slow");
    await api.request("/fast");
    releaseSlow();
    expect((await slowRequest).data).toBe("/slow");
    expect(calls("/auth/refresh")).toBe(1);
  });

  it("signs out when the refresh is refused", async () => {
    const { api, tokens, calls, onSignedOut } = setup(pair(1), () => failure("SESSION_EXPIRED"));
    await expect(api.request("/x")).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(await tokens.get()).toBeNull();
    expect(onSignedOut).toHaveBeenCalledOnce();
    expect(calls("/x")).toBe(1);
  });

  it("keeps the session when the connection drops during the refresh", async () => {
    const { api, tokens, onSignedOut } = setup(pair(1), (path) =>
      path === "/auth/refresh"
        ? Promise.reject(new TypeError("offline"))
        : failure("SESSION_EXPIRED"),
    );
    await expect(api.request("/x")).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(await tokens.get()).toEqual(pair(1));
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("repeats a request only once", async () => {
    const { api, calls } = setup(pair(1), (path) =>
      path === "/auth/refresh"
        ? json(200, { data: { user: {}, tokens: pair(2) } })
        : failure("SESSION_EXPIRED"),
    );
    await expect(api.request("/x")).rejects.toBeInstanceOf(ApiRequestError);
    expect(calls("/x")).toBe(2);
    expect(calls("/auth/refresh")).toBe(1);
  });

  it("does not bring a session back after signing out during a refresh", async () => {
    const { api, tokens } = setup(pair(1), async (path) => {
      if (path !== "/auth/refresh") return failure("SESSION_EXPIRED");
      await tokens.clear();
      return json(200, { data: { user: {}, tokens: pair(2) } });
    });
    await expect(api.request("/x")).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(await tokens.get()).toBeNull();
  });
});

describe("forced update", () => {
  it("is reported on 426, also when it answers a refresh, and keeps the session", async () => {
    const direct = setup(null, () => failure("APP_UPDATE_REQUIRED"));
    await expect(direct.api.request("/x")).rejects.toMatchObject({ code: "APP_UPDATE_REQUIRED" });
    expect(direct.onUpdateRequired).toHaveBeenCalledOnce();

    const refresh = setup(pair(1), (path) =>
      failure(path === "/auth/refresh" ? "APP_UPDATE_REQUIRED" : "SESSION_EXPIRED"),
    );
    await expect(refresh.api.request("/x")).rejects.toMatchObject({ status: 426 });
    expect(refresh.onUpdateRequired).toHaveBeenCalledOnce();
    expect(await refresh.tokens.get()).toEqual(pair(1));
  });
});

describe("session actions", () => {
  const credentials = { phone: "0944000001", password: "12345678" };

  it("stores the tokens after signing in", async () => {
    const user = { id: "u1", firstName: "ليلى" };
    const { api, tokens } = setup(null, () => json(200, { data: { user, tokens: pair(1) } }));
    expect(await createSessionActions(api, tokens).login(credentials)).toEqual(user);
    expect(await tokens.get()).toEqual(pair(1));
  });

  it("shows a wrong password as it is, without trying to refresh", async () => {
    const { api, tokens, calls } = setup(pair(1), () => failure("INVALID_CREDENTIALS"));
    await expect(createSessionActions(api, tokens).login(credentials)).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
    expect(calls("/auth/refresh")).toBe(0);
  });

  it("signs out on the phone even when offline", async () => {
    const { api, tokens } = setup(pair(1), () => Promise.reject(new TypeError("offline")));
    await createSessionActions(api, tokens).logout();
    expect(await tokens.get()).toBeNull();
  });
});

it("retries reads twice, and only when that can help", () => {
  const error = (status: number) => new ApiRequestError("INTERNAL_ERROR", "", status);
  expect(shouldRetry(0, error(0))).toBe(true);
  expect(shouldRetry(1, error(503))).toBe(true);
  expect(shouldRetry(2, error(503))).toBe(false);
  expect(shouldRetry(0, error(404))).toBe(false);
  expect(shouldRetry(0, error(426))).toBe(false);
});
