import type { NextConfig } from "next"

const apiOrigin = (process.env.API_INTERNAL_URL ?? "http://localhost:8000").replace(/\/+$/, "")
const apiPaths = ["/api", "/api/:path*", "/logos/:path*", "/images/silabo/:path*", "/plantilla.schema.json", "/auth/keycloak", "/auth/callback"]
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
]

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  experimental: {
    proxyTimeout: 600_000,
    proxyClientMaxBodySize: "64mb",
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
  async rewrites() {
    return {
      beforeFiles: apiPaths.map((source) => ({ source, destination: `${apiOrigin}${source}` })),
      afterFiles: [],
      fallback: [],
    }
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

export default nextConfig
