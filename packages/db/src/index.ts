import type { PrismaClient } from "../generated/prisma/client";
import { createPrismaClient } from "./create-client";

export * from "../generated/prisma/client";
export { createPrismaClient };

// Survives hot reloads in `next dev`, which would otherwise leak connections.
const globalForPrisma = globalThis as typeof globalThis & { wafferliPrisma?: PrismaClient };

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

/** Created on first use, so builds and tests work without a database. */
export function getPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
  return (globalForPrisma.wafferliPrisma ??= createPrismaClient(url));
}
