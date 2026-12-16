import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";

// Next only reads env files from apps/web; the monorepo keeps one at its root.
// Values already in the environment win.
const rootEnv = resolve(process.cwd(), "../../.env.local");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ["@wafferli/core", "@wafferli/db", "@wafferli/shared"],
};

export default nextConfig;
