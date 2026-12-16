import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Not Prisma's env() helper: it throws when unset, which would break
    // `prisma generate` in builds that have no database access.
    url: process.env.DIRECT_URL ?? "",
  },
});
