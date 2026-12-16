// Must be read as a static `process.env.X` expression so Expo can inline it.
const apiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiUrl) {
  throw new Error("EXPO_PUBLIC_API_URL is missing. Copy .env.example to .env and restart Expo.");
}

/** API origin without a trailing slash. */
export const API_URL = apiUrl.replace(/\/+$/, "");
