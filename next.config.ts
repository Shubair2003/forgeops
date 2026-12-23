import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/**
 * ForgeOps is a local-first, single-user app backed by SQLite.
 * Every page reads live data, so Cache Components / partial prerendering are
 * left off and the root layout opts every route into dynamic rendering.
 */
const root = path.dirname(fileURLToPath(import.meta.url));
// `DESKTOP_BUILD=1 next build` (run by desktop/build.sh) writes a standalone server to
// .next-desktop, so it never replaces the build that `npm start` serves.
const desktop = Boolean(process.env.DESKTOP_BUILD);

const nextConfig: NextConfig = {
  // The native SQLite driver must be required at runtime, not bundled.
  serverExternalPackages: ["better-sqlite3"],
  // `BUILD_STANDALONE=1 next build` produces the self-contained server used by the Dockerfile.
  output: process.env.BUILD_STANDALONE || desktop ? "standalone" : undefined,
  distDir: desktop ? ".next-desktop" : ".next",
  // Trace files from this folder only. Without it, a package-lock.json higher up the disk
  // (for example in the home folder) changes the root and nests the standalone output.
  outputFileTracingRoot: root,
  poweredByHeader: false,
  turbopack: {
    root,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
