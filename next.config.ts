import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Native modules must load from node_modules at runtime, not be bundled.
  serverExternalPackages: ["better-sqlite3", "@napi-rs/canvas", "ag-psd", "archiver"],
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
