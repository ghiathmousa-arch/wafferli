import { z } from "zod";

/**
 * Rows of the Setting table, with the value used when a row is missing. All
 * values are provisional until Ghiath confirms them; admins edit them later.
 */
export const SETTINGS = {
  escalationMinutes: {
    schema: z.object({
      remindStore: z.int().positive(),
      alertAdmin: z.int().positive(),
      autoCancel: z.int().positive(),
    }),
    default: { remindStore: 3, alertAdmin: 7, autoCancel: 15 },
  },
  autoConfirmHours: { schema: z.int().positive(), default: 24 },
  tempBanDays: { schema: z.int().positive(), default: 7 },
  openOrderLimits: {
    schema: z.object({
      newCustomer: z.int().positive(),
      trustedCustomer: z.int().positive(),
    }),
    default: { newCustomer: 1, trustedCustomer: 2 },
  },
  dailyMarketingNotifications: { schema: z.int().nonnegative(), default: 3 },
  minAppVersion: { schema: z.string().regex(/^\d+\.\d+\.\d+$/), default: "0.1.0" },
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS)[K]["schema"]>;

/** Falls back to the default when the stored value is missing or malformed. */
export function parseSetting<K extends SettingKey>(key: K, stored: unknown): SettingValue<K> {
  const result = SETTINGS[key].schema.safeParse(stored);
  return (result.success ? result.data : SETTINGS[key].default) as SettingValue<K>;
}
