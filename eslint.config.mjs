import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

// Used by packages/*. apps/web has its own Next.js config.
export default defineConfig([
  globalIgnores(["**/node_modules/**", "**/generated/**", "**/coverage/**", "apps/**"]),
  ...tseslint.configs.recommended,
]);
