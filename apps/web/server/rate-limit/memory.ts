import type { RateLimitRule } from "./rules";
import type { HitResult, RateLimiter } from "./types";

const MAX_ENTRIES = 10_000;

/**
 * For development and tests, and as a fallback when Redis is down. Each server
 * process counts on its own, so it is not enough in production.
 */
export class MemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; endsAt: number }>();
  private readonly locks = new Map<string, number>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  async hit(rule: RateLimitRule, key: string): Promise<HitResult> {
    const id = `${rule.name}:${key}`;
    let window = this.current(id);
    if (!window) {
      this.prune();
      window = { count: 0, endsAt: this.now() + rule.window * 1000 };
      this.windows.set(id, window);
    }
    const allowed = window.count < rule.limit;
    if (allowed) window.count++;
    return this.result(rule, window, allowed);
  }

  async peek(rule: RateLimitRule, key: string): Promise<HitResult> {
    const window = this.current(`${rule.name}:${key}`);
    if (!window) return { allowed: true, remaining: rule.limit, retryAfterSeconds: 0 };
    return this.result(rule, window, window.count < rule.limit);
  }

  async reset(rule: RateLimitRule, key: string): Promise<void> {
    this.windows.delete(`${rule.name}:${key}`);
  }

  async lock(key: string, seconds: number): Promise<void> {
    this.locks.set(key, this.now() + seconds * 1000);
  }

  async lockedFor(key: string): Promise<number> {
    const left = (this.locks.get(key) ?? 0) - this.now();
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  private current(id: string) {
    const window = this.windows.get(id);
    return window && window.endsAt > this.now() ? window : undefined;
  }

  private result(
    rule: RateLimitRule,
    window: { count: number; endsAt: number },
    allowed: boolean,
  ): HitResult {
    return {
      allowed,
      remaining: rule.limit - window.count,
      retryAfterSeconds: allowed ? 0 : Math.ceil((window.endsAt - this.now()) / 1000),
    };
  }

  private prune() {
    if (this.windows.size < MAX_ENTRIES) return;
    for (const [id, { endsAt }] of this.windows) if (endsAt <= this.now()) this.windows.delete(id);
    for (const [key, endsAt] of this.locks) if (endsAt <= this.now()) this.locks.delete(key);
  }
}
