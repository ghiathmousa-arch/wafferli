import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";

// Prisma 7 does not load env files. Values already in the environment win.
const envFile = fileURLToPath(new URL("../../.env.local", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Not Prisma's env() helper: it throws when unset, which would break
    // `prisma generate` in builds that have no database access.
    url: process.env.DIRECT_URL ?? "",
    // Only used by `migrate dev` and the CI drift check.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
