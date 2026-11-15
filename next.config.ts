import type { NextConfig } from "next";

/**
 * ForgeOps is a local-first, single-user app backed by SQLite.
 * Every page reads live data, so Cache Components / partial prerendering are
 * left off and the root layout opts every route into dynamic rendering.
 */
const nextConfig: NextConfig = {
  // The native SQLite driver must be required at runtime, not bundled.
  serverExternalPackages: ["better-sqlite3"],
  // `BUILD_STANDALONE=1 next build` produces the self-contained server used by the Dockerfile.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
