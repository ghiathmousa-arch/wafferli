import { getPrisma, isDatabaseConfigured } from "@wafferli/db";
import { parseSetting, type SettingKey, type SettingValue } from "@wafferli/shared";

const TTL_MS = 60_000;
const cache = new Map<SettingKey, { value: unknown; expiresAt: number }>();

/** Cached for a minute per server process, so an admin's change takes up to that long. */
export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return parseSetting(key, cached.value);
  if (!isDatabaseConfigured()) return parseSetting(key, undefined);
  const row = await getPrisma().setting.findUnique({ where: { key }, select: { value: true } });
  cache.set(key, { value: row?.value, expiresAt: Date.now() + TTL_MS });
  return parseSetting(key, row?.value);
}
