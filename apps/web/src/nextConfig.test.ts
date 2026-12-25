// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest"
import nextConfig from "../next.config"

const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' blob:; frame-src 'self' blob:; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
]

type Config = typeof nextConfig

const headersOf = async (config: Config): Promise<Map<string, string>> => {
  const [rule] = (await config.headers?.()) ?? []
  return new Map((rule?.headers ?? []).map((header) => [header.key, header.value]))
}

const directivesOf = (policy: string): Map<string, string[]> =>
  new Map(
    policy.split(";").map((directive) => {
      const [name = "", ...sources] = directive.trim().split(/\s+/)
      return [name, sources]
    }),
  )

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe("next.config", () => {
  it("does not announce Next.js in X-Powered-By", () => {
    expect(nextConfig.poweredByHeader).toBe(false)
  })

  it("sends the security headers on every route", async () => {
    expect(await nextConfig.headers?.()).toEqual([
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/onlyoffice-campos/:path*", headers: [{ key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY.replace("script-src 'self' 'unsafe-inline'", "script-src 'self' 'unsafe-inline' 'unsafe-eval'") }] },
    ])
  })

  it("sends the old addresses to the ones that follow the menu", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? []
    expect(redirects.every((redirect) => "permanent" in redirect && redirect.permanent === false)).toBe(true)
    expect(redirects.map((redirect) => [redirect.source, redirect.destination])).toEqual([
      ["/admin/estructura-academica", "/admin/facultades-y-carreras/carreras"],
      ["/admin/estructura-academica", "/admin/facultades-y-carreras/carreras"],
      ["/admin/estructura-academica", "/admin/periodos"],
      ["/admin/estructura-academica/carreras", "/admin/facultades-y-carreras/carreras"],
      ["/admin/estructura-academica/periodos-academicos", "/admin/periodos"],
      ["/admin/estructura-academica", "/admin/facultades-y-carreras/facultades"],
      ["/admin/estructura-academica/:section", "/admin/facultades-y-carreras/facultades"],
      ["/admin/carreras/:path*", "/admin/facultades-y-carreras/carreras/:path*"],
      ["/admin/facultades-y-carreras", "/admin/facultades-y-carreras/facultades"],
      ["/admin/asistente/chats/:path*", "/admin/asistente/uso"],
      ["/coordinacion/revisiones/:path*", "/coordinacion/revision/cola/:path*"],
      ["/coordinacion/revision", "/coordinacion/revision/cola"],
      ["/coordinacion/seguimiento", "/coordinacion/revision/seguimiento"],
      ["/coordinacion/historial", "/coordinacion/revision/historial"],
      ["/coordinacion/documentos-apoyo", "/coordinacion/proyecto-carrera/documentos-apoyo"],
      ["/coordinacion/proyecto-carrera", "/coordinacion/proyecto-carrera/documentos-apoyo"],
      ["/coordinacion/proyecto-carrera", "/coordinacion/proyecto-carrera/banco-de-opciones"],
      ["/docente/historial/:career", "/docente/historial"],
      ["/biblioteca/revisiones/:path*", "/biblioteca/revision/cola/:path*"],
      ["/biblioteca/revision", "/biblioteca/revision/cola"],
      ["/biblioteca/historial", "/biblioteca/revision/historial"],
    ])
    expect(redirects.flatMap((redirect) => ("has" in redirect ? (redirect.has ?? []) : []))).toEqual([
      { type: "query", key: "pestana", value: "carreras" },
      { type: "query", key: "seccion", value: "carrera" },
      { type: "query", key: "seccion", value: "periodo" },
      { type: "query", key: "tab", value: "documentos" },
    ])
  })

  it("publishes ONLYOFFICE under the site itself, keeping the slash its live connection ends with", async () => {
    vi.stubEnv("ONLYOFFICE_INTERNAL_URL", "http://onlyoffice/")
    vi.resetModules()
    const { default: config } = await import("../next.config")
    const rewrites = (await config.rewrites?.()) as { beforeFiles: Array<{ source: string; destination: string }> }
    expect(rewrites.beforeFiles).toContainEqual({ source: "/onlyoffice/:path*", destination: "http://onlyoffice/:path*" })
    expect(config.skipTrailingSlashRedirect).toBe(true)
  })

  it("keeps the headers it already sent, and the policy still blocks framing by other sites, plugins and a foreign base", async () => {
    const headers = await headersOf(nextConfig)
    expect(Object.fromEntries([...headers].filter(([key]) => !key.startsWith("Cross-Origin") && key !== "Content-Security-Policy"))).toEqual({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "SAMEORIGIN",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Strict-Transport-Security": "max-age=63072000",
    })
    const directives = directivesOf(headers.get("Content-Security-Policy") ?? "")
    expect([directives.get("frame-ancestors"), directives.get("object-src"), directives.get("base-uri")]).toEqual([["'self'"], ["'none'"], ["'self'"]])
  })

  it("limits every source to the site itself, with no wildcard and no directive left without a fallback", async () => {
    const directives = directivesOf((await headersOf(nextConfig)).get("Content-Security-Policy") ?? "")
    expect(directives.get("default-src")).toEqual(["'self'"])
    expect(directives.get("form-action")).toEqual(["'self'"])
    expect([...directives.values()].flat().filter((source) => source.includes("*") || /^(https?|wss?):$/.test(source))).toEqual([])
    expect([...directives].filter(([, sources]) => sources.includes("'unsafe-inline'")).map(([name]) => name)).toEqual(["script-src", "style-src"])
    expect([...directives.values()].flat()).not.toContain("'unsafe-eval'")
  })

  it("allows eval only under next dev, where React needs it to rebuild server error stacks", async () => {
    vi.stubEnv("NODE_ENV", "development")
    vi.resetModules()
    const { default: developmentConfig } = await import("../next.config")
    const directives = directivesOf((await headersOf(developmentConfig)).get("Content-Security-Policy") ?? "")
    expect(directives.get("script-src")).toEqual(["'self'", "'unsafe-inline'", "'unsafe-eval'"])
    expect(directives.get("style-src")).toEqual(["'self'", "'unsafe-inline'"])
  })
})
