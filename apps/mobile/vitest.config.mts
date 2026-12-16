import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Plain Node tests for logic. Native modules are mocked; components are not tested here.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)).replace(/[\\/]$/, "") } },
});
