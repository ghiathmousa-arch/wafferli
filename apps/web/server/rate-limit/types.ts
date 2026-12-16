import type { RateLimitRule } from "./rules";

export interface HitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  /** Counts one attempt. Refused attempts must be answered with 429. */
  hit(rule: RateLimitRule, key: string): Promise<HitResult>;
  /** Looks without counting. */
  peek(rule: RateLimitRule, key: string): Promise<HitResult>;
  reset(rule: RateLimitRule, key: string): Promise<void>;
  lock(key: string, seconds: number): Promise<void>;
  /** Seconds left, 0 when not locked. */
  lockedFor(key: string): Promise<number>;
}
