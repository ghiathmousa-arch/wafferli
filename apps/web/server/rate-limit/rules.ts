/** Limits from docs/TECH-PLAN.md. `window` and `LOCK` are in seconds. */
export interface RateLimitRule {
  name: string;
  limit: number;
  window: number;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;

export const RATE_LIMITS = {
  /** Failed sign-ins of customers and stores, counted per phone and per IP. */
  loginPhone: { name: "login-phone", limit: 5, window: 15 * MINUTE },
  loginIp: { name: "login-ip", limit: 5, window: 15 * MINUTE },
  loginAdmin: { name: "login-admin", limit: 3, window: 15 * MINUTE },
  registerIp: { name: "register-ip", limit: 3, window: HOUR },
  registerDevice: { name: "register-device", limit: 3, window: HOUR },
  createOrder: { name: "create-order", limit: 5, window: HOUR },
  publicIp: { name: "public-ip", limit: 120, window: MINUTE },
  upload: { name: "upload", limit: 30, window: HOUR },
} as const satisfies Record<string, RateLimitRule>;

export const ADMIN_LOCK_SECONDS = 5 * MINUTE;
