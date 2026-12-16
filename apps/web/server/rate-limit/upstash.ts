import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { RateLimitRule } from "./rules";
import type { HitResult, RateLimiter } from "./types";

const secondsUntil = (timestamp: number) => Math.max(1, Math.ceil((timestamp - Date.now()) / 1000));

export class UpstashRateLimiter implements RateLimiter {
  private readonly redis: Redis;
  private readonly limiters = new Map<string, Ratelimit>();

  constructor(config: { url: string; token: string }) {
    this.redis = new Redis({ ...config, retry: { retries: 1 } });
  }

  async hit(rule: RateLimitRule, key: string): Promise<HitResult> {
    const { success, remaining, reset } = await this.limiter(rule).limit(key);
    return {
      allowed: success,
      remaining: Math.max(0, remaining),
      retryAfterSeconds: success ? 0 : secondsUntil(reset),
    };
  }

  async peek(rule: RateLimitRule, key: string): Promise<HitResult> {
    const { remaining, reset } = await this.limiter(rule).getRemaining(key);
    const allowed = remaining > 0;
    return {
      allowed,
      remaining: Math.max(0, remaining),
      retryAfterSeconds: allowed ? 0 : secondsUntil(reset),
    };
  }

  async reset(rule: RateLimitRule, key: string): Promise<void> {
    await this.limiter(rule).resetUsedTokens(key);
  }

  async lock(key: string, seconds: number): Promise<void> {
    await this.redis.set(`wafferli:lock:${key}`, 1, { ex: seconds });
  }

  async lockedFor(key: string): Promise<number> {
    return Math.max(0, await this.redis.ttl(`wafferli:lock:${key}`));
  }

  private limiter(rule: RateLimitRule): Ratelimit {
    let limiter = this.limiters.get(rule.name);
    if (!limiter) {
      limiter = new Ratelimit({
        redis: this.redis,
        limiter: Ratelimit.slidingWindow(rule.limit, `${rule.window} s`),
        prefix: `wafferli:${rule.name}`,
        // Off: it would keep blocking a phone after reset() on a successful sign-in.
        ephemeralCache: false,
      });
      this.limiters.set(rule.name, limiter);
    }
    return limiter;
  }
}
