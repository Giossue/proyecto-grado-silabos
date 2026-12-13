import type { NextConfig } from "next"

const apiOrigin = (process.env.API_INTERNAL_URL ?? "http://localhost:8000").replace(/\/+$/, "")
const apiPaths = ["/api", "/api/:path*", "/logos/:path*", "/images/silabo/:path*", "/plantilla.schema.json", "/auth/keycloak", "/auth/callback"]
const officeOrigin = (process.env.ONLYOFFICE_INTERNAL_URL ?? "http://localhost:3020").replace(/\/+$/, "")
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'self' blob:",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ")
const fieldsSecurityPolicy = contentSecurityPolicy.replace(/script-src [^;]*/, "script-src 'self' 'unsafe-inline' 'unsafe-eval'")
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
]

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  skipTrailingSlashRedirect: true,
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  experimental: {
    proxyTimeout: 600_000,
    proxyClientMaxBodySize: "64mb",
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/onlyoffice-campos/:path*", headers: [{ key: "Content-Security-Policy", value: fieldsSecurityPolicy }] },
    ]
  },
  async redirects() {
    const query = (key: string, value: string) => [{ type: "query" as const, key, value }]
    return [
      { source: "/admin/plantilla", has: query("parte", "documento"), destination: "/admin/plantilla-silabo/documento", permanent: false },
      { source: "/admin/plantilla", has: query("editar", "1"), destination: "/admin/plantilla-silabo/formulario", permanent: false },
      { source: "/admin/plantilla", has: query("ver", "docente"), destination: "/admin/plantilla-silabo/vista-docente", permanent: false },
      { source: "/admin/plantilla", has: query("ver", "formato"), destination: "/admin/plantilla-silabo/formato", permanent: false },
      { source: "/admin/plantilla", destination: "/admin/plantilla-silabo", permanent: false },
    ]
  },
  async rewrites() {
    return {
      beforeFiles: [
        ...apiPaths.map((source) => ({ source, destination: `${apiOrigin}${source}` })),
        { source: "/onlyoffice/:path*", destination: `${officeOrigin}/:path*` },
      ],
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
