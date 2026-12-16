const DAY_MS = 24 * 60 * 60 * 1000;

export interface CustomerOutcome {
  status: "CONFIRMED" | "NOT_RECEIVED";
  at: Date;
}

/**
 * "New customer": no confirmed order yet, or the latest outcome is
 * NOT_RECEIVED. Cancellations and orders in progress do not affect it.
 */
export function isNewCustomer(outcomes: readonly CustomerOutcome[]): boolean {
  const latest = outcomes.reduce<CustomerOutcome | null>(
    (last, outcome) => (last === null || outcome.at >= last.at ? outcome : last),
    null,
  );
  return latest === null || latest.status === "NOT_RECEIVED";
}

export interface OpenOrderLimits {
  newCustomer: number;
  trustedCustomer: number;
}

/** Initial values; the admin can change them in Setting. */
export const DEFAULT_OPEN_ORDER_LIMITS: OpenOrderLimits = { newCustomer: 1, trustedCustomer: 2 };

export function getOpenOrderLimit(
  isNew: boolean,
  limits: OpenOrderLimits = DEFAULT_OPEN_ORDER_LIMITS,
): number {
  return isNew ? limits.newCustomer : limits.trustedCustomer;
}

export const NOT_RECEIVED_WINDOW_DAYS = 30;

/**
 * Evaluate right after a NOT_RECEIVED event. This is only a suggestion: the
 * admin decides.
 *
 * A strike is a NOT_RECEIVED within 30 days of the previous one. The first
 * strike suggests a temporary ban, any later strike a permanent one.
 *
 * @param notReceivedAt times of all the customer's NOT_RECEIVED events
 */
export function suggestBan(notReceivedAt: readonly Date[]): "BANNED_TEMP" | "BANNED" | null {
  const times = notReceivedAt.map((date) => date.getTime()).sort((a, b) => a - b);
  const strikes = times.map((time, i) => {
    const previous = times[i - 1];
    return previous !== undefined && time - previous <= NOT_RECEIVED_WINDOW_DAYS * DAY_MS;
  });
  if (!strikes.at(-1)) return null;
  return strikes.filter(Boolean).length > 1 ? "BANNED" : "BANNED_TEMP";
}

/** More than one account on a device alerts the admin; it never bans by itself. */
export function isSharedDevice(userIds: readonly string[]): boolean {
  return new Set(userIds).size > 1;
}

/** A temporary ban ends by itself; without an end date it lasts until an admin lifts it. */
export function isBanned(
  user: { status: "ACTIVE" | "BANNED_TEMP" | "BANNED"; bannedUntil: Date | null },
  now: Date,
): boolean {
  if (user.status === "ACTIVE") return false;
  if (user.status === "BANNED") return true;
  return user.bannedUntil === null || now < user.bannedUntil;
}
