import { describe, expect, it, vi } from "vitest";
import { withFallback } from ".";
import { MemoryRateLimiter } from "./memory";
import type { RateLimiter } from "./types";

vi.mock("@/server/errors/log-error", () => ({ logError: vi.fn() }));

const rule = { name: "test", limit: 2, window: 60 };

describe("MemoryRateLimiter", () => {
  it("allows the limit, then refuses until the window ends", async () => {
    let now = 0;
    const limiter = new MemoryRateLimiter(() => now);
    expect(await limiter.hit(rule, "a")).toMatchObject({ allowed: true, remaining: 1 });
    expect(await limiter.hit(rule, "a")).toMatchObject({ allowed: true, remaining: 0 });
    now = 15_000;
    expect(await limiter.hit(rule, "a")).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 45,
    });
    now = 60_000;
    expect((await limiter.hit(rule, "a")).allowed).toBe(true);
  });

  it("keeps keys and rules apart", async () => {
    const limiter = new MemoryRateLimiter();
    await limiter.hit(rule, "a");
    await limiter.hit(rule, "a");
    expect((await limiter.hit(rule, "b")).allowed).toBe(true);
    expect((await limiter.hit({ ...rule, name: "other" }, "a")).allowed).toBe(true);
  });

  it("peeks without counting, and resets", async () => {
    const limiter = new MemoryRateLimiter();
    for (let i = 0; i < 5; i++) expect((await limiter.peek(rule, "a")).remaining).toBe(2);
    await limiter.hit(rule, "a");
    await limiter.hit(rule, "a");
    expect((await limiter.peek(rule, "a")).allowed).toBe(false);
    await limiter.reset(rule, "a");
    expect((await limiter.peek(rule, "a")).allowed).toBe(true);
  });

  it("locks for a while", async () => {
    let now = 0;
    const limiter = new MemoryRateLimiter(() => now);
    expect(await limiter.lockedFor("x")).toBe(0);
    await limiter.lock("x", 300);
    now = 299_500;
    expect(await limiter.lockedFor("x")).toBe(1);
    now = 300_000;
    expect(await limiter.lockedFor("x")).toBe(0);
  });
});

it("keeps limiting in memory when Redis is down", async () => {
  const down = new Proxy({} as RateLimiter, { get: () => () => Promise.reject(new Error("down")) });
  const limiter = withFallback(down, new MemoryRateLimiter());
  await limiter.hit(rule, "a");
  await limiter.hit(rule, "a");
  expect((await limiter.hit(rule, "a")).allowed).toBe(false);
});
