// @vitest-environment node
import "reflect-metadata"
import { Controller, Get, Module } from "@nestjs/common"
import type { NestExpressApplication } from "@nestjs/platform-express"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { configureApi, useJsonNotFound, useSecurityHeaders } from "./bootstrap"
import { WebReply } from "./common/http/web-reply"
import { WebResponseExpressAdapter } from "./common/http/web-response.adapter"
import { apiJson } from "./server/http/responses"

const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'none'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"

const BASELINE = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy": CONTENT_SECURITY_POLICY,
  "strict-transport-security": "max-age=63072000",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "cross-origin-embedder-policy": "require-corp",
}

@Controller("probe")
class ProbeController {
  @Get("ok")
  ok(): WebReply {
    return new WebReply(apiJson({ ok: true }))
  }

  @Get("unauthenticated")
  unauthenticated(): WebReply {
    return new WebReply(apiJson({ message: "Unauthenticated." }, 401))
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

let app: NestExpressApplication

const headersOf = async (path: string): Promise<Record<string, unknown>> => (await request(app.getHttpServer()).get(path)).headers

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [ProbeModule] }).compile()
  app = moduleRef.createNestApplication<NestExpressApplication>(new WebResponseExpressAdapter(), { bodyParser: false, logger: false })
  useSecurityHeaders(app)
  configureApi(app)
  await app.init()
  useJsonNotFound(app)
})

afterAll(async () => {
  await app.close()
})

describe("API security headers", () => {
  it("adds the baseline headers to error answers and hides X-Powered-By", async () => {
    const headers = await headersOf("/api/v1/probe/unauthenticated")
    expect(headers).toMatchObject(BASELINE)
    expect(headers["x-powered-by"]).toBeUndefined()
  })

  it("adds them to routes Nest does not know", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/does-not-exist")
    expect(response.status).toBe(404)
    expect(response.headers).toMatchObject(BASELINE)
  })

  it("keeps the headers it already sent, and the policy still blocks framing by other sites, plugins and a foreign base", async () => {
    const headers = await headersOf("/api/v1/probe/unauthenticated")
    expect(headers).toMatchObject({
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-frame-options": "SAMEORIGIN",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "strict-transport-security": "max-age=63072000",
    })
    const policy = String(headers["content-security-policy"]).split("; ")
    expect(policy).toEqual(expect.arrayContaining(["frame-ancestors 'self'", "object-src 'none'", "base-uri 'self'"]))
  })

  it("lets a route keep its stricter headers, once each", async () => {
    const headers = await headersOf("/api/v1/probe/ok")
    expect(headers["x-frame-options"]).toBe("DENY")
    expect(headers["content-security-policy"]).toBe("frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'")
    expect(headers["permissions-policy"]).toBe("camera=(), geolocation=(), microphone=()")
    expect(headers["strict-transport-security"]).toBe("max-age=63072000")
    expect(headers["cross-origin-resource-policy"]).toBe("same-origin")
    expect([headers["cross-origin-opener-policy"], headers["cross-origin-embedder-policy"]]).toEqual(["same-origin", "require-corp"])
  })
})

describe("paths no route handles", () => {
  it.each([
    ["/", "/"],
    ["/1195141014538951892", "1195141014538951892"],
    ["/auth/3062285606130603516", "auth/3062285606130603516"],
    ["/latest/meta-data/", "latest/meta-data"],
  ])("answers %s with the API's JSON 404 instead of an HTML page", async (path, route) => {
    const response = await request(app.getHttpServer()).get(path).set("Accept", "text/html")
    expect([response.status, response.headers["content-type"]]).toEqual([404, "application/json"])
    expect(response.body).toEqual({ message: `The route ${route} could not be found.` })
    expect(response.headers).toMatchObject(BASELINE)
  })

  it("still lets the routes answer, and unknown API routes keep their JSON 404", async () => {
    expect((await request(app.getHttpServer()).get("/api/v1/probe/ok")).status).toBe(200)
    const unknown = await request(app.getHttpServer()).get("/api/v1/does-not-exist")
    expect([unknown.status, unknown.body]).toEqual([404, { message: "The route api/v1/does-not-exist could not be found." }])
  })
})
