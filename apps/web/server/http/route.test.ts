import type {
  CartProblem,
  DeliveryFeeResult,
  PlacementProblem,
  TransitionResult,
} from "@wafferli/core";
import { ERRORS, type ErrorCode } from "@wafferli/shared";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { logError } from "@/server/errors/log-error";
import { ApiError } from "./api-error";
import { ok } from "./respond";
import { parseBody, route } from "./route";

vi.mock("@/server/errors/log-error", () => ({ logError: vi.fn() }));
vi.spyOn(console, "info").mockImplementation(() => {});

const post = (body: string) =>
  new NextRequest("http://localhost/api/v1/test?phone=0933123456", { method: "POST", body });

beforeEach(() => {
  vi.mocked(logError).mockClear();
  vi.mocked(console.info).mockClear();
});

describe("route", () => {
  it("returns data in the unified shape with a request id", async () => {
    const response = await route(() => ok([1], { meta: { nextCursor: "c" } }))(post("{}"), {});
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Request-Id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ data: [1], meta: { nextCursor: "c" } });
  });

  it("turns an ApiError into its status and Arabic message, without logging it", async () => {
    const response = await route(() => {
      throw new ApiError("OFFER_EXPIRED", { offerId: "o1" });
    })(post("{}"), {});
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: "OFFER_EXPIRED",
        message: ERRORS.OFFER_EXPIRED.message,
        details: { offerId: "o1" },
      },
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it("hides and records an unexpected error under the same request id", async () => {
    const boom = new Error("secret internals");
    const response = await route(() => Promise.reject(boom))(post("{}"), {});
    const text = await response.text();
    const requestId = response.headers.get("X-Request-Id");
    expect(response.status).toBe(500);
    expect(text).not.toContain("secret internals");
    expect(JSON.parse(text).error.details).toEqual({ requestId });
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      boom,
      expect.objectContaining({ source: "API", requestId }),
    );
  });

  it("reports invalid fields and malformed JSON", async () => {
    const handler = route(async (request) =>
      ok(await parseBody(request, z.object({ name: z.string("اكتب الاسم") }))),
    );
    const invalid = await handler(post("{}"), {});
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR", details: { fields: { name: ["اكتب الاسم"] } } },
    });
    const malformed = await handler(post("{"), {});
    expect(await malformed.json()).toMatchObject({ error: { code: "INVALID_JSON" } });
  });

  it("does not run requests that another website sends", async () => {
    const handler = vi.fn(() => ok(null));
    const from = (origin: string) =>
      new NextRequest("http://localhost/api/v1/test", { headers: { host: "localhost", origin } });
    for (const origin of ["https://evil.test", "http://localhost:8081", "null"]) {
      const response = await route(handler)(from(origin), {});
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe("ORIGIN_NOT_ALLOWED");
    }
    expect(handler).not.toHaveBeenCalled();

    const own = await route(handler)(from("http://localhost"), {});
    expect(own.status).toBe(200);
    expect([...own.headers.keys()].filter((key) => key.includes("allow-origin"))).toEqual([]);
  });

  it("does not log the query string", async () => {
    await route(() => ok(null))(post("{}"), {});
    expect(vi.mocked(console.info).mock.calls.flat().join()).not.toContain("0933123456");
  });
});

it("has an error code for every problem core can report", () => {
  type CoreCode =
    | CartProblem
    | PlacementProblem
    | Extract<DeliveryFeeResult, { ok: false }>["code"]
    | Extract<TransitionResult, { ok: false }>["code"];
  expectTypeOf<CoreCode>().toExtend<ErrorCode>();
});
