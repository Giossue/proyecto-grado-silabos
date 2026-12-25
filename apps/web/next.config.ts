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
  "connect-src 'self' blob:",
  "frame-src 'self' blob:",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ")
const faculties = "/admin/facultades-y-carreras/facultades"
const careers = "/admin/facultades-y-carreras/carreras"
const oldStructure = "/admin/estructura-academica"
const query = (key: string, value: string) => [{ type: "query" as const, key, value }]
const coordination = "/coordinacion"
const library = "/biblioteca"
const movedPages = [
  { source: oldStructure, has: query("pestana", "carreras"), destination: careers },
  { source: oldStructure, has: query("seccion", "carrera"), destination: careers },
  { source: oldStructure, has: query("seccion", "periodo"), destination: "/admin/periodos" },
  { source: `${oldStructure}/carreras`, destination: careers },
  { source: `${oldStructure}/periodos-academicos`, destination: "/admin/periodos" },
  { source: oldStructure, destination: faculties },
  { source: `${oldStructure}/:section`, destination: faculties },
  { source: "/admin/carreras/:path*", destination: `${careers}/:path*` },
  { source: "/admin/facultades-y-carreras", destination: faculties },
  { source: "/admin/asistente/chats/:path*", destination: "/admin/asistente/uso" },
  { source: `${coordination}/revisiones/:path*`, destination: `${coordination}/revision/cola/:path*` },
  { source: `${coordination}/revision`, destination: `${coordination}/revision/cola` },
  { source: `${coordination}/seguimiento`, destination: `${coordination}/revision/seguimiento` },
  { source: `${coordination}/historial`, destination: `${coordination}/revision/historial` },
  { source: `${coordination}/documentos-apoyo`, destination: `${coordination}/proyecto-carrera/documentos-apoyo` },
  { source: `${coordination}/proyecto-carrera`, has: query("tab", "documentos"), destination: `${coordination}/proyecto-carrera/documentos-apoyo` },
  { source: `${coordination}/proyecto-carrera`, destination: `${coordination}/proyecto-carrera/banco-de-opciones` },
  { source: "/docente/historial/:career", destination: "/docente/historial" },
  { source: `${library}/revisiones/:path*`, destination: `${library}/revision/cola/:path*` },
  { source: `${library}/revision`, destination: `${library}/revision/cola` },
  { source: `${library}/historial`, destination: `${library}/revision/historial` },
]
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
    return movedPages.map((page) => ({ ...page, permanent: false }))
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
