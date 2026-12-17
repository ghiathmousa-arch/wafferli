/** Limits from docs/TECH-PLAN.md. `window` and the lock are in seconds. */
export interface RateLimitRule {
  name: string;
  limit: number;
  window: number;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;

export const RATE_LIMITS = {
  // Strict per phone and device. Loose per IP, only against floods: mobile
  // networks put many customers behind one address.
  /** Failed sign-ins of customers and stores. */
  loginPhone: { name: "login-phone", limit: 5, window: 15 * MINUTE },
  loginDevice: { name: "login-device", limit: 5, window: 15 * MINUTE },
  loginIp: { name: "login-ip", limit: 30, window: 15 * MINUTE },
  /** Failed admin sign-ins, per account and IP together. */
  loginAdmin: { name: "login-admin", limit: 3, window: 15 * MINUTE },
  /** IPs that failed on one admin account. Reaching it alerts; it never locks. */
  loginAdminIps: { name: "login-admin-ips", limit: 3, window: 15 * MINUTE },
  registerPhone: { name: "register-phone", limit: 3, window: HOUR },
  registerDevice: { name: "register-device", limit: 3, window: HOUR },
  registerIp: { name: "register-ip", limit: 20, window: HOUR },
  /** Wrong current passwords while changing it, per user. */
  changePassword: { name: "change-password", limit: 5, window: 15 * MINUTE },
  createOrder: { name: "create-order", limit: 5, window: HOUR },
  publicIp: { name: "public-ip", limit: 120, window: MINUTE },
  /** Batches of views and clicks, per device (or IP without one). The app sends one every 30 seconds. */
  telemetry: { name: "telemetry", limit: 10, window: MINUTE },
  upload: { name: "upload", limit: 30, window: HOUR },
} as const satisfies Record<string, RateLimitRule>;

export const ADMIN_LOCK_SECONDS = 15 * MINUTE;
