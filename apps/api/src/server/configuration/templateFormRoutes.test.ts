// @vitest-environment node
import "reflect-metadata"
import { Test } from "@nestjs/testing"
import type { NestExpressApplication } from "@nestjs/platform-express"
import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { createRateLimiter } from "../http/throttle"
import { configureApi } from "../../bootstrap"
import { WebResponseExpressAdapter } from "../../common/http/web-response.adapter"
import { PrismaService } from "../../prisma/prisma.service"
import { AuthModule } from "../../modules/auth/auth.module"
import { AUTH_BRIDGE, RATE_LIMITER } from "../../modules/auth/auth.tokens"
import { FallbackModule } from "../../modules/fallback/fallback.module"
import { TemplateFormRepository } from "../../modules/template/template-form.repository"
import { TemplateProvisionRepository } from "../../modules/template/template-provision.repository"
import { TemplateModule } from "../../modules/template/template.module"
import { TemplateRepository } from "../../modules/template/template.repository"
import type { TemplateFormStore } from "./templateFormStore"
import { fakeTemplateStore, goldenTemplate, TEMPLATE_ID, type FakeTemplateWorld } from "./testing"

const COOKIE = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const BASE = `/api/v1/admin/template/${TEMPLATE_ID}`
const EMPTY_DOCUMENT = { type: "doc", content: [{ type: "paragraph" }] }
const FORM = {
  secciones: [
    {
      clave: "datos",
      titulo: "  Datos generales ",
      preguntas: [
        { clave: "descripcion", nombre: "Descripción", tipo: "parrafo", obligatoria: true, ia_puede_leer: true },
        { clave: "modalidad", nombre: "Modalidad", tipo: "opciones", obligatoria: false, ia_puede_leer: false, ajustes: { opciones: ["Presencial", "En línea"] } },
      ],
    },
  ],
}
const SAVED_FORM = { secciones: [{ ...FORM.secciones[0], titulo: "Datos generales" }] }
const paragraph = (...content: object[]) => ({ type: "doc", content: [{ type: "paragraph", content }] })
const variable = (origen: string, clave: string) => ({ type: "variable", attrs: { origen, clave } })

type State = { world: FakeWorld; templates: FakeTemplateWorld; locked: boolean; formulario: unknown; documento: unknown; writes: string[] }

let app: NestExpressApplication
let state: State

function live<T extends object>(pick: () => T): T {
  return new Proxy({} as T, {
    get: (_target, property) => {
      if (state === undefined) return undefined
      const value = (pick() as Record<string | symbol, unknown>)[property]
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(pick()) : value
    },
  })
}

const forms: TemplateFormStore = {
  parts: async (id) => (id === TEMPLATE_ID ? { formulario: state.formulario, documento: state.documento } : null),
  transaction: (work) =>
    work({
      lockedForm: async (id) => (state.writes.push(`lock:${id}`), state.formulario),
      saveForm: async (id, form) => (state.writes.push(`form:${id}`), (state.formulario = structuredClone(form))),
      saveDocument: async (id, document) => (state.writes.push(`document:${id}`), (state.documento = structuredClone(document))),
    }),
}

function signedIn(role: string): FakeWorld {
  return {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ id: golden.roleId, role, ...(role === "administrador" ? { careerId: null } : {}) })],
  }
}

beforeEach(() => {
  state = { world: signedIn("administrador"), templates: { template: goldenTemplate(), values: [] }, locked: false, formulario: { secciones: [] }, documento: EMPTY_DOCUMENT, writes: [] }
})

beforeAll(async () => {
  vi.stubEnv("APP_KEY", `base64:${Buffer.alloc(32).toString("base64")}`)
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6399/15")
  const moduleRef = await Test.createTestingModule({ imports: [AuthModule, TemplateModule, FallbackModule] })
    .overrideProvider(AUTH_BRIDGE)
    .useValue(live(() => fakeDeps(state.world)))
    .overrideProvider(RATE_LIMITER)
    .useValue(createRateLimiter())
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(TemplateRepository)
    .useValue(live(() => fakeTemplateStore(state.templates)))
    .overrideProvider(TemplateProvisionRepository)
    .useValue({ store: { templateLocked: async () => state.locked, transaction: async () => Promise.reject(new Error("unused")) } })
    .overrideProvider(TemplateFormRepository)
    .useValue({ store: forms })
    .compile()
  app = moduleRef.createNestApplication<NestExpressApplication>(new WebResponseExpressAdapter(), { bodyParser: false })
  configureApi(app)
  await app.init()
})

afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
})

function call(method: "get" | "put", path: string, body?: unknown, withCookie = true) {
  const pending = request(app.getHttpServer())[method](path).set("accept", "application/json").set("referer", "http://localhost:3000/admin/plantilla").set("host", "localhost:3000").set("x-csrf-token", golden.csrfToken)
  if (withCookie) pending.set("cookie", COOKIE)
  return body === undefined ? pending : pending.set("content-type", "application/json").send(JSON.stringify(body))
}

describe("GET admin/template/{template}/form", () => {
  it("returns the form, the document and the system data the document can use", async () => {
    state.formulario = SAVED_FORM

    const answer = await call("get", `${BASE}/form`)

    expect(answer.status).toBe(200)
    expect(Object.keys(answer.body)).toEqual(["formulario", "documento", "variables_sistema"])
    expect(answer.body.formulario).toEqual(SAVED_FORM)
    expect(answer.body.documento).toEqual(EMPTY_DOCUMENT)
    expect(answer.body.variables_sistema.map((item: { clave: string }) => item.clave)).toEqual(Object.keys(goldenTemplate().definition.variables))
    expect(answer.body.variables_sistema.slice(0, 2)).toEqual([
      { clave: "nombre_facultad", nombre: "Nombre de la facultad" },
      { clave: "nombre_carrera", nombre: "Nombre de la carrera" },
    ])
  })
})

describe("PUT admin/template/{template}/form", () => {
  it("rejects an invalid form with the Spanish messages and saves nothing", async () => {
    const repeated = { secciones: [{ ...FORM.secciones[0], preguntas: [FORM.secciones[0].preguntas[0], FORM.secciones[0].preguntas[0]] }] }
    const badKey = { secciones: [{ ...FORM.secciones[0], preguntas: [{ ...FORM.secciones[0].preguntas[0], clave: "Mala Clave" }] }] }

    expect((await call("put", `${BASE}/form`, { formulario: repeated })).body).toEqual({
      message: "La clave «descripcion» está repetida",
      errors: { "formulario.secciones.0.preguntas.1.clave": ["La clave «descripcion» está repetida"] },
    })
    const wrong = await call("put", `${BASE}/form`, { formulario: badKey })
    expect(wrong.status).toBe(422)
    expect(wrong.body.errors).toEqual({
      "formulario.secciones.0.preguntas.0.clave": ["La clave «Mala Clave» debe empezar con una letra minúscula y usar solo minúsculas, números y guiones bajos"],
    })
    const missing = await call("put", `${BASE}/form`, {})
    expect([missing.status, missing.body]).toEqual([422, { message: "El formulario no es válido", errors: { formulario: ["El formulario no es válido"] } }])
    expect(state.writes).toEqual([])
  })

  it("saves a valid form as the schema reads it and returns the saved value", async () => {
    const answer = await call("put", `${BASE}/form`, { formulario: FORM })

    expect([answer.status, answer.body]).toEqual([200, { message: "Formulario guardado.", formulario: SAVED_FORM }])
    expect(state.formulario).toEqual(SAVED_FORM)
    expect(state.documento).toEqual(EMPTY_DOCUMENT)
    expect(state.writes).toEqual([`form:${TEMPLATE_ID}`])
  })
})

describe("PUT admin/template/{template}/document", () => {
  it("rejects variables that are neither in the form nor in the system data and saves nothing", async () => {
    state.formulario = SAVED_FORM
    const documento = paragraph(variable("formulario", "descripcion"), variable("formulario", "no_existe"), variable("sistema", "dato_raro"))

    const answer = await call("put", `${BASE}/document`, { documento })

    expect([answer.status, answer.body]).toEqual([
      422,
      {
        message: "La variable «no_existe» no existe en el formulario (y 1 error más)",
        errors: { documento: ["La variable «no_existe» no existe en el formulario", "La variable «dato_raro» no existe en los datos del sistema"] },
      },
    ])
    expect(state.documento).toEqual(EMPTY_DOCUMENT)
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`])
  })

  it("saves a valid document exactly as sent and returns the saved value", async () => {
    state.formulario = SAVED_FORM
    const documento = paragraph({ type: "text", text: "Carrera: " }, variable("sistema", "nombre_carrera"), { type: "text", text: " · " }, variable("formulario", "descripcion"))

    const answer = await call("put", `${BASE}/document`, { documento })

    expect([answer.status, answer.body]).toEqual([200, { message: "Documento guardado.", documento }])
    expect(state.documento).toEqual(documento)
    expect(state.formulario).toEqual(SAVED_FORM)
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`, `document:${TEMPLATE_ID}`])
  })
})

describe("form and document routes", () => {
  it("keep the form and the document while a syllabus process is open", async () => {
    state.locked = true
    state.formulario = SAVED_FORM
    const locked = { message: "Proceso activo", errors: { process: ["Proceso activo"] } }

    for (const [path, body] of [["form", { formulario: FORM }], ["document", { documento: paragraph(variable("formulario", "descripcion")) }]] as const) {
      const answer = await call("put", `${BASE}/${path}`, body)
      expect([answer.status, answer.body], path).toEqual([422, locked])
    }
    expect(state.writes).toEqual([])
  })

  it("belong to Administration only", async () => {
    const calls = [() => call("get", `${BASE}/form`), () => call("put", `${BASE}/form`, { formulario: FORM }), () => call("put", `${BASE}/document`, { documento: EMPTY_DOCUMENT })]
    for (const send of calls) expect((await send()).status).toBe(200)
    state.writes = []

    for (const role of ["docente", "coordinador", "bibliotecario"]) {
      state.world = signedIn(role)
      for (const send of calls) expect((await send()).status, role).toBe(403)
    }
    expect((await call("get", `${BASE}/form`, undefined, false)).status).toBe(401)
    expect((await call("put", `${BASE}/form`, { formulario: FORM }, false)).status).toBe(401)
    expect(state.writes).toEqual([])
  })
})
