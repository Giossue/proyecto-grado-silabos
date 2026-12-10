// @vitest-environment node
import "reflect-metadata"
import { createHash } from "node:crypto"
import { Test } from "@nestjs/testing"
import type { NestExpressApplication } from "@nestjs/platform-express"
import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import JSZip from "jszip"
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
import { TEMPLATE_STORAGE } from "../../modules/template/template.tokens"
import type { StorageWriter } from "../http/storageWriter"
import type { StoredObjectInput } from "../academic/supportDocumentWrites"
import type { StoredTemplateDocument, TemplateFormStore } from "./templateFormStore"
import { fakeTemplateStore, goldenTemplate, TEMPLATE_ID, type FakeTemplateWorld } from "./testing"

const COOKIE = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const BASE = `/api/v1/admin/template/${TEMPLATE_ID}`
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const OLD_ID = "01a1c5ba-10b4-7129-925f-c28a94893301"
const OLD_DOCUMENT: StoredTemplateDocument = { id: OLD_ID, disk: "private", path: `plantillas/${TEMPLATE_ID}/${OLD_ID}.docx` }
const OLD_BYTES = Buffer.from("documento anterior")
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
const WORD = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`
const sdt = (alias: string, clave: string) => `<w:sdt><w:sdtPr><w:alias w:val="${alias}"/><w:tag w:val="${JSON.stringify({ clave }).replace(/"/g, "&quot;")}"/></w:sdtPr><w:sdtContent><w:r><w:t>${alias}</w:t></w:r></w:sdtContent></w:sdt>`

async function docx(body: string[], header: string[] = []): Promise<Buffer> {
  const zip = new JSZip()
  zip.file("word/document.xml", `<w:document ${WORD}><w:body><w:p>${body.join("")}</w:p></w:body></w:document>`)
  if (header.length > 0) zip.file("word/header1.xml", `<w:hdr ${WORD}><w:p>${header.join("")}</w:p></w:hdr>`)
  return zip.generateAsync({ type: "nodebuffer" })
}

type State = {
  world: FakeWorld
  templates: FakeTemplateWorld
  locked: boolean
  formulario: unknown
  documento: StoredTemplateDocument | null
  sent: string | null
  objects: Map<string, StoredObjectInput>
  files: Map<string, Buffer>
  writes: string[]
}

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
      lockedTemplate: async (id) => (state.writes.push(`lock:${id}`), id === TEMPLATE_ID ? { formulario: state.formulario, documento: state.documento } : null),
      saveForm: async (id, form) => (state.writes.push(`form:${id}`), (state.formulario = structuredClone(form))),
      insertObject: async (row) => (state.writes.push(`object:${row.id}`), void state.objects.set(row.id, row)),
      saveDocument: async (id, objectId) => {
        state.writes.push(`document:${objectId}`)
        const row = state.objects.get(objectId) as StoredObjectInput
        state.documento = { id: row.id, disk: row.disk, path: row.path }
      },
      deleteUnusedObject: async (id) => (state.writes.push(`delete:${id}`), state.sent !== id && state.objects.delete(id)),
    }),
}

const storage: StorageWriter = {
  root: "/memoria",
  path: (disk, relative) => `/memoria/${disk}/${relative}`,
  put: async (disk, relative, contents) => void state.files.set(`${disk}:${relative}`, Buffer.from(contents)),
  get: async (disk, relative) => {
    const bytes = state.files.get(`${disk}:${relative}`)
    if (bytes === undefined) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" })
    return bytes
  },
  exists: async (disk, relative) => state.files.has(`${disk}:${relative}`),
  size: async (disk, relative) => state.files.get(`${disk}:${relative}`)?.length ?? 0,
  delete: async (disk, relative) => void state.files.delete(`${disk}:${relative}`),
  deleteDirectory: async () => undefined,
}

function signedIn(role: string): FakeWorld {
  return {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ id: golden.roleId, role, ...(role === "administrador" ? { careerId: null } : {}) })],
  }
}

beforeEach(() => {
  state = {
    world: signedIn("administrador"),
    templates: { template: goldenTemplate(), values: [] },
    locked: false,
    formulario: { secciones: [] },
    documento: null,
    sent: null, objects: new Map(),
    files: new Map(),
    writes: [],
  }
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
    .overrideProvider(TEMPLATE_STORAGE)
    .useValue(storage)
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

function upload(bytes: Buffer, name = "plantilla.docx", withCookie = true) {
  return call("put", `${BASE}/document`, undefined, withCookie).attach("documento", bytes, name)
}

function download(withCookie = true) {
  return call("get", `${BASE}/document`, undefined, withCookie)
    .buffer(true)
    .parse((response, done) => {
      const chunks: Buffer[] = []
      response.on("data", (chunk: Buffer) => chunks.push(chunk))
      response.on("end", () => done(null, Buffer.concat(chunks)))
    })
}

function storeOld(): void {
  state.documento = OLD_DOCUMENT
  state.objects.set(OLD_ID, { id: OLD_ID, disk: "private", path: OLD_DOCUMENT.path, name: "documento-plantilla.docx", mime: DOCX_MIME, size: OLD_BYTES.length, sha256: "0".repeat(64), classification: "documento_plantilla", ownerId: null, storedAt: NOW - 100 })
  state.files.set(`private:${OLD_DOCUMENT.path}`, OLD_BYTES)
}

describe("GET admin/template/{template}/form", () => {
  it("returns the form, the system data the document can use and whether a Word document is stored", async () => {
    state.formulario = SAVED_FORM

    const answer = await call("get", `${BASE}/form`)

    expect(answer.status).toBe(200)
    expect(Object.keys(answer.body)).toEqual(["formulario", "variables_sistema", "tiene_documento"])
    expect(answer.body.formulario).toEqual(SAVED_FORM)
    expect(answer.body.tiene_documento).toBe(false)
    expect(answer.body.variables_sistema.map((item: { clave: string }) => item.clave)).toEqual(Object.keys(goldenTemplate().definition.variables))
    expect(answer.body.variables_sistema.slice(0, 2)).toEqual([
      { clave: "nombre_facultad", nombre: "Nombre de la facultad" },
      { clave: "nombre_carrera", nombre: "Nombre de la carrera" },
    ])
    storeOld()
    expect((await call("get", `${BASE}/form`)).body.tiene_documento).toBe(true)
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
    expect(state.documento).toBeNull()
    expect(state.writes).toEqual([`form:${TEMPLATE_ID}`])
  })
})

describe("GET admin/template/{template}/document", () => {
  it("answers 404 while there is no Word document", async () => {
    const answer = await call("get", `${BASE}/document`)

    expect([answer.status, answer.body]).toEqual([404, { message: "Todavía no hay documento." }])
  })

  it("returns the stored Word document bytes", async () => {
    storeOld()

    const answer = await download()

    expect(answer.status).toBe(200)
    expect(answer.headers["content-type"]).toBe(DOCX_MIME)
    expect(Buffer.compare(answer.body as Buffer, OLD_BYTES)).toBe(0)
  })
})

describe("PUT admin/template/{template}/document", () => {
  it("stores the Word document, replaces the previous file and returns its fields", async () => {
    state.formulario = SAVED_FORM
    storeOld()
    const bytes = await docx([sdt("Descripción", "formulario:descripcion"), sdt("Carrera", "sistema:nombre_carrera")], [sdt("Facultad", "sistema:nombre_facultad")])

    const answer = await upload(bytes)

    expect([answer.status, answer.body]).toEqual([
      200,
      {
        message: "Documento guardado.",
        campos: [
          { clave: "descripcion", origen: "formulario", alias: "Descripción" },
          { clave: "nombre_carrera", origen: "sistema", alias: "Carrera" },
          { clave: "nombre_facultad", origen: "sistema", alias: "Facultad" },
        ],
      },
    ])
    const saved = state.documento as StoredTemplateDocument
    expect(saved.id).not.toBe(OLD_ID)
    expect(saved).toEqual({ id: saved.id, disk: "private", path: `plantillas/${TEMPLATE_ID}/${saved.id}.docx` })
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`, `object:${saved.id}`, `document:${saved.id}`, `delete:${OLD_ID}`])
    expect(state.objects.get(saved.id)).toEqual({
      id: saved.id,
      disk: "private",
      path: saved.path,
      name: "documento-plantilla.docx",
      mime: DOCX_MIME,
      size: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      classification: "documento_plantilla",
      ownerId: makeUser().id,
      storedAt: NOW,
    })
    expect([...state.files.keys()]).toEqual([`private:${saved.path}`])
    expect(Buffer.compare(state.files.get(`private:${saved.path}`) as Buffer, bytes)).toBe(0)
    expect(state.formulario).toEqual(SAVED_FORM)
    expect(Buffer.compare((await download()).body as Buffer, bytes)).toBe(0)
  })

  it("keeps the previous file when a sent syllabus still prints with it", async () => {
    state.formulario = SAVED_FORM
    storeOld()
    state.sent = OLD_ID

    expect((await upload(await docx([sdt("Descripción", "formulario:descripcion")]))).status).toBe(200)
    expect([...state.files.keys()]).toHaveLength(2)
    expect(state.documento?.id).not.toBe(OLD_ID)
  })

  it("rejects fields that are neither in the form nor in the system data and stores nothing", async () => {
    state.formulario = SAVED_FORM
    storeOld()
    const bytes = await docx([sdt("Descripción", "formulario:descripcion"), sdt("Pregunta borrada", "formulario:no_existe")], [sdt("Dato raro", "sistema:dato_raro"), sdt("Sin origen", "descripcion")])

    const answer = await upload(bytes)

    expect([answer.status, answer.body]).toEqual([
      422,
      {
        message: "El campo «Pregunta borrada» no existe en el formulario ni en los datos del sistema (y 2 errores más)",
        errors: {
          documento: [
            "El campo «Pregunta borrada» no existe en el formulario ni en los datos del sistema",
            "El campo «Dato raro» no existe en el formulario ni en los datos del sistema",
            "El campo «Sin origen» no existe en el formulario ni en los datos del sistema",
          ],
        },
      },
    ])
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`])
    expect(state.documento).toEqual(OLD_DOCUMENT)
    expect([...state.files.keys()]).toEqual([`private:${OLD_DOCUMENT.path}`])
  })

  it("accepts only a .docx file of at most 10 MB and stores nothing otherwise", async () => {
    const notWord = { message: "El documento debe ser un archivo de Word (.docx).", errors: { documento: ["El documento debe ser un archivo de Word (.docx)."] } }
    const valid = await docx([sdt("Carrera", "sistema:nombre_carrera")])

    const pdf = await upload(Buffer.from("%PDF-1.7"), "plantilla.pdf")
    expect([pdf.status, pdf.body]).toEqual([422, notWord])
    expect((await upload(valid, "plantilla.pdf")).body).toEqual(notWord)
    expect((await upload(Buffer.from("no soy un zip"), "plantilla.docx")).body).toEqual(notWord)
    expect((await upload(await new JSZip().file("hola.txt", "hola").generateAsync({ type: "nodebuffer" }))).body).toEqual(notWord)
    const big = await upload(Buffer.concat([valid, Buffer.alloc(10 * 1024 * 1024 + 1 - valid.length)]))
    expect([big.status, big.body]).toEqual([422, { message: "El documento no puede pesar más de 10 MB.", errors: { documento: ["El documento no puede pesar más de 10 MB."] } }])
    const missing = await call("put", `${BASE}/document`, undefined).field("otro", "valor")
    expect([missing.status, missing.body]).toEqual([422, { message: "Adjunte el documento de Word (.docx).", errors: { documento: ["Adjunte el documento de Word (.docx)."] } }])
    expect(state.writes).toEqual([])
    expect(state.files.size).toBe(0)
  })
})

describe("form and document routes", () => {
  it("keep the form and the document while a syllabus process is open", async () => {
    state.locked = true
    state.formulario = SAVED_FORM
    const locked = { message: "Proceso activo", errors: { process: ["Proceso activo"] } }

    const form = await call("put", `${BASE}/form`, { formulario: FORM })
    const document = await upload(await docx([sdt("Descripción", "formulario:descripcion")]))

    expect([form.status, form.body]).toEqual([422, locked])
    expect([document.status, document.body]).toEqual([422, locked])
    expect(state.writes).toEqual([])
    expect(state.files.size).toBe(0)
  })

  it("belong to Administration only", async () => {
    const bytes = await docx([sdt("Carrera", "sistema:nombre_carrera")])
    const calls = [() => call("get", `${BASE}/form`), () => call("put", `${BASE}/form`, { formulario: FORM }), () => upload(bytes), () => download()]
    for (const send of calls) expect((await send()).status).toBe(200)
    state.writes = []
    const files = [...state.files.keys()]

    for (const role of ["docente", "coordinador", "bibliotecario"]) {
      state.world = signedIn(role)
      for (const send of calls) expect((await send()).status, role).toBe(403)
    }
    expect((await call("get", `${BASE}/form`, undefined, false)).status).toBe(401)
    expect((await call("put", `${BASE}/form`, { formulario: FORM }, false)).status).toBe(401)
    expect((await upload(bytes, "plantilla.docx", false)).status).toBe(401)
    expect((await download(false)).status).toBe(401)
    expect(state.writes).toEqual([])
    expect([...state.files.keys()]).toEqual(files)
  })
})
