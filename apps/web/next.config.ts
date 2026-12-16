import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";
import { API_CSP, contentSecurityPolicy, SECURITY_HEADERS } from "./server/security/headers";

// Next only reads env files from apps/web; the monorepo keeps one at its root.
// Values already in the environment win.
const rootEnv = resolve(process.cwd(), "../../.env.local");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ["@wafferli/core", "@wafferli/db", "@wafferli/shared"],
  poweredByHeader: false,
  headers: async () => [
    { source: "/:path*", headers: SECURITY_HEADERS },
    // The panels get a stricter one, with a nonce, from proxy.ts.
    {
      source: "/:path((?!api/|admin$|admin/|store$|store/).*)",
      headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy() }],
    },
    {
      source: "/api/:path*",
      headers: [
        { key: "Content-Security-Policy", value: API_CSP },
        { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
      ],
    },
  ],
};

export default nextConfig;
