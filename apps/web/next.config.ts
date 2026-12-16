import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ["@wafferli/core", "@wafferli/db", "@wafferli/shared"],
};

export default nextConfig;
