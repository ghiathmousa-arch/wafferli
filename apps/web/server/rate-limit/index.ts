import { logError } from "@/server/errors/log-error";
import { ApiError } from "@/server/http/api-error";
import { MemoryRateLimiter } from "./memory";
import type { RateLimitRule } from "./rules";
import type { RateLimiter } from "./types";
import { UpstashRateLimiter } from "./upstash";

export { ADMIN_LOCK_SECONDS, RATE_LIMITS } from "./rules";

/** Falls back to counting in memory while Redis is unreachable, instead of failing sign-in. */
export function withFallback(primary: RateLimiter, fallback: RateLimiter): RateLimiter {
  const attempt = async <T>(run: (limiter: RateLimiter) => Promise<T>): Promise<T> => {
    try {
      return await run(primary);
    } catch (error) {
      await logError(error, { source: "API" });
      return run(fallback);
    }
  };
  return {
    hit: (rule, key) => attempt((limiter) => limiter.hit(rule, key)),
    peek: (rule, key) => attempt((limiter) => limiter.peek(rule, key)),
    reset: (rule, key) => attempt((limiter) => limiter.reset(rule, key)),
    lock: (key, seconds) => attempt((limiter) => limiter.lock(key, seconds)),
    lockedFor: (key) => attempt((limiter) => limiter.lockedFor(key)),
  };
}

let instance: RateLimiter | undefined;

export function getRateLimiter(): RateLimiter {
  if (instance) return instance;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    instance = withFallback(new UpstashRateLimiter({ url, token }), new MemoryRateLimiter());
  } else {
    if (process.env.NODE_ENV === "production") {
      console.warn("Upstash is not configured: rate limits are counted per server process only.");
    }
    instance = new MemoryRateLimiter();
  }
  return instance;
}

export function tooManyRequests(retryAfterSeconds: number): ApiError {
  return new ApiError(
    "RATE_LIMITED",
    { retryAfterSeconds },
    { "Retry-After": String(retryAfterSeconds) },
  );
}

/** Counts one request and throws 429 when the limit is reached. */
export async function enforceRateLimit(rule: RateLimitRule, key: string): Promise<void> {
  const result = await getRateLimiter().hit(rule, key);
  if (!result.allowed) throw tooManyRequests(result.retryAfterSeconds);
}
