// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, apiPage, listenToSession } from "./client";
import { errorMessage, fieldErrors, isCode, toRequestError } from "./errors";

const fetchMock = vi.fn<typeof fetch>();
const answer = (status: number, body: unknown, headers = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });
const failure = (status: number, code: string, details?: object, headers?: object) =>
  answer(status, { error: { code, message: "من السيرفر", details } }, headers);
const requestOf = (call: number) => fetchMock.mock.calls[call] as [string, RequestInit];
const headerOf = (call: number, name: string) =>
  (requestOf(call)[1].headers as Record<string, string>)[name];

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  document.cookie = "wf_csrf=first";
});
afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("sends the query, and the CSRF token only with changes", async () => {
    fetchMock.mockImplementation(async () => answer(200, { data: [1], meta: { nextCursor: "n" } }));
    const page = await apiPage("/store/offers", { query: { tab: "review", cursor: undefined } });
    expect(page).toEqual({ data: [1], meta: { nextCursor: "n" } });
    expect(requestOf(0)[0]).toBe("/api/v1/store/offers?tab=review");
    expect(headerOf(0, "X-CSRF-Token")).toBeUndefined();

    await api("/store/open-state", { method: "PUT", body: { open: true } });
    expect(requestOf(1)[1]).toMatchObject({ method: "PUT", body: '{"open":true}' });
    expect(headerOf(1, "X-CSRF-Token")).toBe("first");
    expect(headerOf(1, "X-Device-Id")).toBe(headerOf(0, "X-Device-Id"));
  });

  it("renews the session once for requests that fail together, with the new CSRF token", async () => {
    let renewed = false;
    fetchMock.mockImplementation(async (input) => {
      if (String(input).endsWith("/auth/refresh")) {
        renewed = true;
        document.cookie = "wf_csrf=second";
        return answer(200, { data: { user: {} } });
      }
      return renewed ? answer(200, { data: "ok" }) : failure(401, "SESSION_EXPIRED");
    });
    await expect(
      Promise.all([api("/a"), api("/b", { method: "POST", body: {} })]),
    ).resolves.toEqual(["ok", "ok"]);
    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls.filter((url) => url.endsWith("/auth/refresh"))).toHaveLength(1);
    expect(headerOf(urls.lastIndexOf("/api/v1/b"), "X-CSRF-Token")).toBe("second");
  });

  it("reports the end of the session and a temporary password", async () => {
    const heard = vi.fn();
    const stop = listenToSession(heard);
    fetchMock.mockImplementation(async () => failure(401, "SESSION_EXPIRED"));
    await expect(api("/a")).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    expect(heard).toHaveBeenLastCalledWith("signed-out");

    fetchMock.mockImplementation(async () => failure(403, "PASSWORD_CHANGE_REQUIRED"));
    await expect(api("/a")).rejects.toMatchObject({ status: 403 });
    expect(heard).toHaveBeenLastCalledWith("password-change");
    stop();
  });

  it("does not treat a wrong password as an ended session", async () => {
    fetchMock.mockImplementation(async () => failure(401, "INVALID_CREDENTIALS"));
    await expect(api("/auth/login", { method: "POST", body: {} })).rejects.toMatchObject({
      message: "الرقم أو كلمة السر غلط",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("explains a missing connection", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api("/a")).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      message: "ما في اتصال بالإنترنت",
      status: 0,
    });
  });
});

describe("errors", () => {
  it("shows our text for a code, and never the text of something else", () => {
    expect(toRequestError(502, "<html>Bad gateway</html>").message).toBe(
      "صار خطأ عنا، جرّب مرة تانية",
    );
    expect(toRequestError(400, { error: { code: "MADE_UP", message: "x" } }).code).toBe(
      "INTERNAL_ERROR",
    );
    expect(errorMessage(new Error("secret"))).toBe("صار خطأ عنا، جرّب مرة تانية");
  });

  it("reads the fields and the waiting time", () => {
    const error = toRequestError(
      400,
      { error: { code: "VALIDATION_ERROR", details: { fields: { name: ["فاضي", "x"], a: [] } } } },
      null,
    );
    expect(fieldErrors(error)).toEqual({ name: "فاضي" });
    expect(fieldErrors(new Error())).toEqual({});
    const limited = toRequestError(429, { error: { code: "RATE_LIMITED" } }, "90");
    expect(limited.retryAfter).toBe(90);
    expect(isCode(limited, "CONFLICT", "RATE_LIMITED")).toBe(true);
  });
});
