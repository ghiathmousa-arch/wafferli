import type { AuthTokens } from "@wafferli/shared";
import * as SecureStore from "expo-secure-store";
import type { TokenStore } from "@/lib/api/client";

const KEY = "wafferli.tokens";

/** Both tokens under one key, so that a crash can never leave a mixed pair. */
export function createTokenStore(): TokenStore {
  // undefined = not read from the disk yet
  let cached: AuthTokens | null | undefined;

  return {
    async get() {
      if (cached === undefined) {
        const stored = await read();
        // A set() or clear() may have finished while the disk was being read.
        if (cached === undefined) cached = stored;
      }
      return cached;
    },
    async set(tokens) {
      cached = tokens;
      await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
    },
    async clear() {
      cached = null;
      await SecureStore.deleteItemAsync(KEY);
    },
  };
}

async function read(): Promise<AuthTokens | null> {
  try {
    const text = await SecureStore.getItemAsync(KEY);
    if (!text) return null;
    const value = JSON.parse(text) as Partial<AuthTokens>;
    if (!value.accessToken || !value.refreshToken) return null;
    return { accessToken: value.accessToken, refreshToken: value.refreshToken };
  } catch {
    // Android can lose the key, e.g. after restoring a backup. Signing in again fixes it.
    return null;
  }
}
