import type { NextConfig } from "next";

/**
 * Server-side proxy for /api → backend. The client uses the relative
 * API_BASE ("/api/v1") by default, so requests stay same-origin in dev,
 * prod and Docker (no CORS, cookies work as-is). Setting NEXT_PUBLIC_API_URL
 * at build time switches the client to direct cross-origin calls instead,
 * in which case this proxy is simply unused.
 */
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
