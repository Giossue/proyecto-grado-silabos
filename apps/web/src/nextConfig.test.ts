// @vitest-environment node
import { describe, expect, it } from "vitest"
import nextConfig from "../next.config"

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
]

describe("next.config", () => {
  it("does not announce Next.js in X-Powered-By", () => {
    expect(nextConfig.poweredByHeader).toBe(false)
  })

  it("sends the security headers on every route", async () => {
    expect(await nextConfig.headers?.()).toEqual([{ source: "/:path*", headers: SECURITY_HEADERS }])
  })

  it("keeps the content policy from restricting scripts, styles or form posts", async () => {
    const [rule] = (await nextConfig.headers?.()) ?? []
    const policy = rule?.headers.find((header) => header.key === "Content-Security-Policy")?.value ?? ""
    const directives = policy.split(";").map((directive) => directive.trim().split(" ")[0])
    expect(directives).toEqual(["frame-ancestors", "object-src", "base-uri"])
  })
})
