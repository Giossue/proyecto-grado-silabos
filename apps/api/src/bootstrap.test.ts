// @vitest-environment node
import "reflect-metadata"
import { Controller, Get, Module } from "@nestjs/common"
import type { NestExpressApplication } from "@nestjs/platform-express"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { configureApi, useSecurityHeaders } from "./bootstrap"
import { WebReply } from "./common/http/web-reply"
import { WebResponseExpressAdapter } from "./common/http/web-response.adapter"
import { apiJson } from "./server/http/responses"

const BASELINE = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy": "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
  "strict-transport-security": "max-age=63072000",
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

  it("lets a route keep its stricter headers, once each", async () => {
    const headers = await headersOf("/api/v1/probe/ok")
    expect(headers["x-frame-options"]).toBe("DENY")
    expect(headers["content-security-policy"]).toBe("frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'")
    expect(headers["permissions-policy"]).toBe("camera=(), geolocation=(), microphone=()")
    expect(headers["strict-transport-security"]).toBe("max-age=63072000")
  })
})
