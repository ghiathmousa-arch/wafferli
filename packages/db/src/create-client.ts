import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "postgres"]);

/**
 * Neon's driver talks to Neon's WebSocket proxy, so a plain PostgreSQL (local
 * or in CI) needs the regular `pg` driver.
 */
export function createPrismaClient(connectionString: string): PrismaClient {
  const isLocal = LOCAL_HOSTS.has(new URL(connectionString).hostname);
  const adapter = isLocal
    ? new PrismaPg({ connectionString })
    : new PrismaNeon({ connectionString });
  return new PrismaClient({ adapter });
}
