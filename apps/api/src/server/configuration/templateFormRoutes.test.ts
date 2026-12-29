// @vitest-environment node
import "reflect-metadata"
import { createHash, createHmac } from "node:crypto"
import { readFile } from "node:fs/promises"
import { Test } from "@nestjs/testing"
import type { NestExpressApplication } from "@nestjs/platform-express"
import request from "supertest"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import JSZip from "jszip"
import { createRateLimiter } from "../http/throttle"
import { configureApi } from "../../bootstrap"
import { WebResponseExpressAdapter } from "../../common/http/web-response.adapter"
import { PrismaService } from "../../prisma/prisma.service"
import { AuthModule } from "../../modules/auth/auth.module"
import { AUTH_BRIDGE, RATE_LIMITER } from "../../modules/auth/auth.tokens"
import { PROFILE_REPOSITORY } from "../../modules/auth/identity.tokens"
import { FallbackModule } from "../../modules/fallback/fallback.module"
import { TemplateFormRepository } from "../../modules/template/template-form.repository"
import { TemplateProvisionRepository } from "../../modules/template/template-provision.repository"
import { TemplateModule } from "../../modules/template/template.module"
import { TemplateRepository } from "../../modules/template/template.repository"
import { TEMPLATE_SHEETS, TEMPLATE_STORAGE } from "../../modules/template/template.tokens"
import { publicPath } from "../http/storage"
import type { StorageWriter } from "../http/storageWriter"
import type { StoredObjectInput } from "../academic/supportDocumentWrites"
import { formVersion } from "./formTemplate"
import { signJwt } from "./onlyoffice"
import type { SheetBase, SheetBaseStore } from "./sheetBaseStore"
import { templateFormOf } from "./templateFormRoutes"
import type { StoredTemplateDocument, TemplateFormStore } from "./templateFormStore"
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"
import { fakeTemplateStore, goldenTemplate, TEMPLATE_ID, type FakeTemplateWorld } from "./testing"

const COOKIE = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const BASE = `/api/v1/admin/template/${TEMPLATE_ID}`
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const OLD_ID = "01a1c5ba-10b4-7129-925f-c28a94893301"
const OLD_DOCUMENT: StoredTemplateDocument = { id: OLD_ID, disk: "private", path: `plantillas/${TEMPLATE_ID}/${OLD_ID}.docx` }
const OLD_BYTES = Buffer.from("documento anterior")
const SECRET = "clave-de-onlyoffice"
const PDF = Buffer.from("%PDF-1.7 vista previa")
const FORM = {
  secciones: [
    {
      clave: "datos",
      titulo: "  Datos generales ",
      ia_puede_leer: false,
      preguntas: [
        { clave: "descripcion", nombre: "Descripción", tipo: "parrafo", obligatoria: true },
        { clave: "modalidad", nombre: "Modalidad", tipo: "desplegable", obligatoria: false, ajustes: { opciones: ["Presencial", "En línea"] } },
      ],
    },
  ],
}
const SAVED_FORM = { secciones: [{ ...FORM.secciones[0], titulo: "Datos generales" }] }
const WORD = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`
const sdt = (alias: string, clave: string) => `<w:sdt><w:sdtPr><w:alias w:val="${alias}"/><w:tag w:val="${JSON.stringify({ clave }).replace(/"/g, "&quot;")}"/></w:sdtPr><w:sdtContent><w:r><w:t>${alias}</w:t></w:r></w:sdtContent></w:sdt>`

const NO_SHEET_BASE = "No se pudo copiar al Formulario la alineación de la hoja: vuelva a abrir «Editar documento» y guarde"
const OTHER_SHEET = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b"
const alignAttrs = (align?: string) => ({ colspan: 1, rowspan: 1, ...(align ? { textAlign: align } : {}) })
const unitsGrid = (fixed?: string, answer?: string) => ({
  type: "table",
  content: [
    {
      type: "tableRow",
      content: [
        { type: "tableHeader", attrs: alignAttrs(fixed), content: [{ type: "paragraph", content: [{ type: "text", text: "Unidad" }] }] },
        { type: "tableCell", attrs: alignAttrs(answer), content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "nombre", kind: "texto", options: [], value: null } }] }] },
      ],
    },
  ],
})
const unitsForm = (fixed?: string, answer?: string) => ({ secciones: [{ clave: "datos", titulo: "Datos generales", ia_puede_leer: false, preguntas: [{ clave: "unidades", nombre: "Unidades", tipo: "tabla", obligatoria: true, ajustes: { cuadricula: unitsGrid(fixed, answer) } }] }] })
const jcOf = (align: string) => (align ? `<w:pPr><w:jc w:val="${align}"/></w:pPr>` : "")
const unitsCaption = `<w:tblPr><w:tblCaption w:val="{&quot;clave&quot;:&quot;formulario:unidades&quot;}"/></w:tblPr>`
const unitsSheet = (fixed = "", answer = "", extra = "") =>
  `<w:tbl>${unitsCaption}<w:tr><w:tc><w:p>${jcOf(fixed)}<w:r><w:t>Unidad</w:t></w:r></w:p></w:tc><w:tc><w:p>${jcOf(answer)}${sdt("Nombre", "formulario:unidades/nombre")}</w:p></w:tc>${extra}</w:tr></w:tbl>`

async function sheetDocx(table: string): Promise<Buffer> {
  const zip = new JSZip()
  zip.file("word/document.xml", `<w:document ${WORD}><w:body>${table}<w:p/></w:body></w:document>`)
  return zip.generateAsync({ type: "nodebuffer" })
}

async function sheetAligns(bytes: Buffer): Promise<Array<string | null>> {
  const xml = await (await JSZip.loadAsync(bytes)).file("word/document.xml")!.async("string")
  return [...xml.matchAll(/<w:tc>(.*?)<\/w:tc>/g)].map(([, cell]) => /<w:jc w:val="(\w+)"\/>/.exec(cell!)?.[1] ?? null)
}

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
  objects: Map<string, StoredObjectInput>
  used: Set<string>
  files: Map<string, Buffer>
  writes: string[]
  reads: string[]
  sheets: Map<string, SheetBase>
  redisDown: boolean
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
  parts: async (id) => (state.reads.push(id), id === TEMPLATE_ID ? { formulario: state.formulario, documento: state.documento } : null),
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
      deleteUnusedDocuments: async (keep) => {
        const others = [...state.objects.values()].filter((row) => row.classification === "documento_plantilla" && row.id !== keep && !state.used.has(row.id))
        for (const row of others) {
          state.writes.push(`delete:${row.id}`)
          state.objects.delete(row.id)
        }
        return others.map((row) => ({ id: row.id, disk: row.disk, path: row.path }))
      },
    }),
}

const sheets: SheetBaseStore = {
  put: async (sheet, base) => {
    if (state.redisDown) throw new Error("Redis no responde")
    state.sheets.set(sheet, structuredClone(base))
  },
  get: async (sheet) => {
    if (state.redisDown) throw new Error("Redis no responde")
    return structuredClone(state.sheets.get(sheet) ?? null)
  },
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
  vi.stubEnv("ONLYOFFICE_JWT_SECRET", SECRET)
  vi.stubEnv("ONLYOFFICE_DOCUMENT_URL", "http://api:8000/")
  vi.stubEnv("COLLABORA_URL", "http://collabora:9980")
  state = {
    world: signedIn("administrador"),
    templates: { template: goldenTemplate() },
    locked: false,
    formulario: { secciones: [] },
    documento: null,
    objects: new Map(),
    used: new Set(),
    files: new Map(),
    writes: [],
    reads: [],
    sheets: new Map(),
    redisDown: false,
  }
})

beforeAll(async () => {
  vi.stubEnv("APP_KEY", `base64:${Buffer.alloc(32).toString("base64")}`)
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6399/15")
  vi.stubEnv("FRONTEND_URL", "https://silabos.ueb.edu.ec,http://localhost:3000")
  const moduleRef = await Test.createTestingModule({ imports: [AuthModule, TemplateModule, FallbackModule] })
    .overrideProvider(AUTH_BRIDGE)
    .useValue(live(() => fakeDeps(state.world)))
    .overrideProvider(RATE_LIMITER)
    .useValue(createRateLimiter())
    .overrideProvider(PROFILE_REPOSITORY)
    .useValue({ find: async (id: string) => (id === makeUser().id ? { name: "Ana Pérez", email: "ana@ueb.edu.ec" } : null) })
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
    .overrideProvider(TEMPLATE_SHEETS)
    .useValue(sheets)
    .compile()
  app = moduleRef.createNestApplication<NestExpressApplication>(new WebResponseExpressAdapter(), { bodyParser: false })
  configureApi(app)
  await app.init()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
})

function call(method: "get" | "put" | "post", path: string, body?: unknown, withCookie = true) {
  const pending = request(app.getHttpServer())[method](path).set("accept", "application/json").set("referer", "http://localhost:3000/admin/plantilla").set("host", "localhost:3000").set("x-csrf-token", golden.csrfToken)
  if (withCookie) pending.set("cookie", `${COOKIE}; silabos-ueb.session_token=1`)
  return body === undefined ? pending : pending.set("content-type", "application/json").send(JSON.stringify(body))
}

function upload(bytes: Buffer, name = "plantilla.docx", withCookie = true) {
  return call("put", `${BASE}/document`, undefined, withCookie).attach("documento", bytes, name)
}

function binary(pending: request.Test) {
  return pending.buffer(true).parse((response, done) => {
    const chunks: Buffer[] = []
    response.on("data", (chunk: Buffer) => chunks.push(chunk))
    response.on("end", () => done(null, Buffer.concat(chunks)))
  })
}

function download(withCookie = true) {
  return binary(call("get", `${BASE}/document`, undefined, withCookie))
}

function editor(withCookie = true) {
  return call("get", `${BASE}/document/editor`, undefined, withCookie)
}

function draftEditor(body?: unknown, withCookie = true) {
  return call("post", `${BASE}/document/editor`, body, withCookie)
}

function withForm(bytes: Buffer, formulario: unknown) {
  return call("put", `${BASE}/document`).field("formulario", JSON.stringify(formulario)).attach("documento", bytes, "plantilla.docx")
}

function uploadSheet(bytes: Buffer, hoja?: string) {
  const pending = call("put", `${BASE}/document`)
  if (hoja !== undefined) pending.field("hoja", hoja)
  return pending.attach("documento", bytes, "plantilla.docx")
}

function fromServer(query: string) {
  return request(app.getHttpServer()).get(`/api/v1/onlyoffice/documento${query}`)
}

const documentToken = (changes: Record<string, unknown> = {}, secret = SECRET) => signJwt({ uso: "documento", plantilla: TEMPLATE_ID, exp: NOW + 600, ...changes }, secret)

function jwtContent(token: string): unknown {
  const [header, content, signature] = token.split(".")
  expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ alg: "HS256", typ: "JWT" })
  expect(signature).toBe(createHmac("sha256", SECRET).update(`${header}.${content}`).digest("base64url"))
  return JSON.parse(Buffer.from(content, "base64url").toString())
}

function stubConverter(answer: () => Response | Promise<Response> = () => new Response(new Uint8Array(PDF))): { url: string; file: File }[] {
  const sent: { url: string; file: File }[] = []
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ url, file: (init.body as FormData).get("data") as File })
    return answer()
  })
  return sent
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
    expect(Object.keys(answer.body)).toEqual(["formulario", "variables_sistema", "tiene_documento", "preguntas_en_documento"])
    expect(answer.body.formulario).toEqual(SAVED_FORM)
    expect(answer.body.tiene_documento).toBe(false)
    expect(answer.body.variables_sistema.map((item: { clave: string }) => item.clave)).toEqual(Object.keys(goldenTemplate().definition.variables).filter((key) => !["nombre_campus", "correquisitos_asignatura", "formacion_docente"].includes(key)))
    expect(answer.body.variables_sistema.slice(0, 2)).toEqual([
      { clave: "nombre_facultad", nombre: "Nombre de la facultad" },
      { clave: "nombre_carrera", nombre: "Nombre de la carrera" },
    ])
    expect(answer.body.preguntas_en_documento).toEqual([])
    storeOld()
    expect((await call("get", `${BASE}/form`)).body.tiene_documento).toBe(true)
  })

  it("dice qué preguntas están puestas en el Word guardado, también por sus marcas, las celdas de su tabla o el encabezado", async () => {
    const bytes = await docx([sdt("Modalidad", "formulario:modalidad=A/B"), sdt("Nombre", "formulario:unidades/nombre"), sdt("Horas", "formulario:unidades/horas"), sdt("Carrera", "sistema:nombre_carrera")], [sdt("Descripción", "formulario:descripcion")])
    const files = { exists: async () => true, get: async () => bytes }

    const answer = await templateFormOf(goldenTemplate(), { ...forms, parts: async () => ({ formulario: SAVED_FORM, documento: OLD_DOCUMENT }) }, files)

    expect((await answer.json()).preguntas_en_documento).toEqual(["modalidad", "unidades", "descripcion"])
  })

  it.each([
    ["no se puede leer", { exists: async () => true, get: async () => OLD_BYTES }],
    ["no está en el almacenamiento", { exists: async () => false, get: async () => OLD_BYTES }],
    ["no responde el almacenamiento", { exists: async () => Promise.reject(new Error("MinIO no responde")), get: async () => OLD_BYTES }],
  ])("entrega el formulario aunque el Word %s, sin saber qué preguntas tiene", async (_case, files) => {
    const answer = await templateFormOf(goldenTemplate(), { ...forms, parts: async () => ({ formulario: SAVED_FORM, documento: OLD_DOCUMENT }) }, files)

    expect(answer.status).toBe(200)
    expect(await answer.json()).toMatchObject({ formulario: SAVED_FORM, tiene_documento: true, preguntas_en_documento: null })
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

    expect([answer.status, answer.body]).toEqual([200, { message: "Formulario guardado.", formulario: SAVED_FORM, version: formVersion(SAVED_FORM) }])
    expect(state.formulario).toEqual(SAVED_FORM)
    expect(state.documento).toBeNull()
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`, `form:${TEMPLATE_ID}`])
  })

  it("saves a question that shows by a system datum, and rejects one that uses a datum the teacher's form cannot know or compare", async () => {
    const shownBy = (regla: Record<string, unknown>) => ({ secciones: [{ ...FORM.secciones[0], preguntas: [{ ...FORM.secciones[0].preguntas[0], ajustes: undefined, condiciones: { union: "o", reglas: [regla] } }] }] })
    const errors = async (regla: Record<string, unknown>) => {
      const answer = await call("put", `${BASE}/form`, { formulario: shownBy(regla) })
      return answer.status === 200 ? [] : Object.values(answer.body.errors as Record<string, string[]>).flat()
    }
    const name = FORM.secciones[0].preguntas[0].nombre

    expect(await errors({ dato: "nombre_coordinador", prueba: "contiene", valor: "Ana" })).toEqual([`«${name}» se muestra según un dato que no existe o que no se conoce mientras el docente escribe`])
    expect(await errors({ dato: "inventado", prueba: "vacia" })).toEqual([`«${name}» se muestra según un dato que no existe o que no se conoce mientras el docente escribe`])
    expect(await errors({ dato: "modalidad_estudio", prueba: "mayor", valor: "3" })).toEqual([`«${name}» usa una comparación que «Modalidad de estudio» no admite`])
    expect(await errors({ dato: "horas_practicas", prueba: "igual", valor: "muchas" })).toEqual([`Escriba un número para comparar «Horas de prácticas (APE)» en «${name}»`])
    expect(state.writes).toEqual([])
    expect(await errors({ dato: "horas_practicas", prueba: "mayor", valor: "0" })).toEqual([])
    expect((state.formulario as typeof FORM).secciones[0].preguntas[0]).toMatchObject({ condiciones: { union: "o", reglas: [{ dato: "horas_practicas", prueba: "mayor", valor: "0" }] } })
  })

  it("si el formulario cambió después de abrirlo no lo pisa, salvo que se confirme", async () => {
    const opened = formVersion(state.formulario)
    const other = { secciones: [{ ...SAVED_FORM.secciones[0], titulo: "De otra persona" }] }
    expect((await call("put", `${BASE}/form`, { formulario: other, version: opened })).status).toBe(200)
    const late = await call("put", `${BASE}/form`, { formulario: FORM, version: opened })
    expect([late.status, late.body.code]).toEqual([409, "cambio_simultaneo"])
    expect(state.formulario).toEqual(other)
    expect((await call("put", `${BASE}/form`, { formulario: FORM, version: opened, reemplazar: true })).status).toBe(200)
    expect(state.formulario).toEqual(SAVED_FORM)
  })

  it("still saves the form alone and leaves the stored Word document as it is", async () => {
    storeOld()

    expect((await call("put", `${BASE}/form`, { formulario: FORM })).status).toBe(200)
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`, `form:${TEMPLATE_ID}`])
    expect(state.formulario).toEqual(SAVED_FORM)
    expect(state.documento).toEqual(OLD_DOCUMENT)
    expect([...state.files.keys()]).toEqual([`private:${OLD_DOCUMENT.path}`])
  })

  it("saves the initial text of a paragraph, and rejects one that a teacher could not write", async () => {
    const withText = (...content: unknown[]) => ({ secciones: [{ ...SAVED_FORM.secciones[0], preguntas: [{ ...FORM.secciones[0].preguntas[0], ajustes: { texto_inicial: { type: "doc", content } } }] }] })
    const good = withText({ type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Respeto", marks: [{ type: "bold" }] }] }] }] })

    expect((await call("put", `${BASE}/form`, { formulario: good })).body).toEqual({ message: "Formulario guardado.", formulario: good, version: formVersion(good) })
    state.writes = []
    const bad = await call("put", `${BASE}/form`, { formulario: withText({ type: "video" }) })
    expect([bad.status, Object.keys(bad.body.errors)]).toEqual([422, ["formulario"]])
    expect(bad.body.errors.formulario[0]).toContain("«Descripción»")
    expect(state.writes).toEqual([])
  })
})

describe("POST admin/template/{template}/form/preview", () => {
  const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
  const choice = () => ({ ...FORM.secciones[0].preguntas[1], ajustes: { opciones: ["Sí", "No"] } })
  const under = (clave: string, opcion: string) => ({ clave, nombre: clave, tipo: "corta", obligatoria: true, mostrar_si: { pregunta: "modalidad", opciones: [opcion] } })
  const formWith = () => ({ secciones: [{ ...FORM.secciones[0], preguntas: [{ ...FORM.secciones[0].preguntas[0], ajustes: { texto_inicial: text("Respeto") } }, choice(), under("con", "Sí"), under("sin", "No")] }] })

  it("shows the form as the teacher sees it, with the initial text, and saves nothing", async () => {
    const answer = await call("post", `${BASE}/form/preview`, { formulario: formWith() })
    expect(answer.status).toBe(200)
    const fields = answer.body.sections.flatMap((section: { fields: { key: string }[] }) => section.fields)
    expect(JSON.stringify(fields[0].value)).toContain("Respeto")
    expect(fields.map(({ key }: { key: string }) => key)).toContain("descripcion")
    expect(state.writes).toEqual([])
  })

  it("says what is missing in the form", async () => {
    const answer = await call("post", `${BASE}/form/preview`, { formulario: { secciones: [{ ...FORM.secciones[0], titulo: "" }] } })
    expect([answer.status, answer.body.message]).toEqual([422, "Escriba el título de la sección"])
  })
})

describe("GET admin/template/{template}/document", () => {
  it("answers 404 while there is no Word document", async () => {
    const answer = await call("get", `${BASE}/document`)

    expect([answer.status, answer.body]).toEqual([404, { message: "No hay documento guardado." }])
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
  it("gives two documents saved in the same second different files, so one never deletes the other", async () => {
    state.formulario = SAVED_FORM
    storeOld()
    const paths: string[] = []
    for (const field of ["nombre_carrera", "nombre_facultad"]) {
      expect((await upload(await docx([sdt("Dato", `sistema:${field}`)]))).status).toBe(200)
      paths.push((state.documento as StoredTemplateDocument).path)
    }
    expect(new Set(paths).size).toBe(2)
  })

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
        avisos: [],
        formulario_cambiado: false,
        version: formVersion(SAVED_FORM),
      },
    ])
    const saved = state.documento as StoredTemplateDocument
    expect(saved.id).not.toBe(OLD_ID)
    expect(saved).toEqual({ id: saved.id, disk: "private", path: `formato-silabo/plantilla-2027-01-15-03-00-00-${saved.id.slice(-6)}.docx` })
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

  it("always deletes the previous document and its file", async () => {
    state.formulario = SAVED_FORM
    storeOld()

    expect((await upload(await docx([sdt("Descripción", "formulario:descripcion")]))).status).toBe(200)
    expect(state.documento?.id).not.toBe(OLD_ID)
    expect(state.objects.has(OLD_ID)).toBe(false)
    expect([...state.files.keys()]).toEqual([`private:${state.documento!.path}`])
  })

  it("keeps the file of a Word document that a syllabus used", async () => {
    state.formulario = SAVED_FORM
    storeOld()
    state.used.add(OLD_ID)

    expect((await upload(await docx([sdt("Descripción", "formulario:descripcion")]))).status).toBe(200)

    expect([...state.files.keys()].sort()).toEqual([`private:${OLD_DOCUMENT.path}`, `private:${state.documento!.path}`].sort())
    expect([...state.objects.keys()]).toContain(OLD_ID)
  })

  it("also deletes the Word documents kept from before that nobody used, so only the one just saved remains", async () => {
    state.formulario = SAVED_FORM
    storeOld()
    const kept = { id: "01a2bbbb-0000-7000-8000-00000000d0c1", disk: "private", path: "plantillas/plantilla-vieja.docx" }
    state.objects.set(kept.id, { ...state.objects.get(OLD_ID)!, ...kept })
    state.files.set(`private:${kept.path}`, Buffer.from("guardado antes"))

    expect((await upload(await docx([sdt("Descripción", "formulario:descripcion")]))).status).toBe(200)

    expect([...state.objects.values()].filter((row) => row.classification === "documento_plantilla").map((row) => row.id)).toEqual([state.documento!.id])
    expect([...state.files.keys()]).toEqual([`private:${state.documento!.path}`])
  })

  it("saves the form sent with the Word document in the same request, and checks the fields against that form", async () => {
    state.formulario = SAVED_FORM
    storeOld()
    const sent = { secciones: [{ ...SAVED_FORM.secciones[0], preguntas: [...SAVED_FORM.secciones[0].preguntas, { clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true }] }] }

    const answer = await withForm(await docx([sdt("Tema", "formulario:tema")]), sent)

    expect([answer.status, answer.body]).toEqual([200, { message: "Documento guardado.", campos: [{ clave: "tema", origen: "formulario", alias: "Tema" }], avisos: [], formulario_cambiado: false, version: formVersion(sent) }])
    const saved = state.documento as StoredTemplateDocument
    expect(state.formulario).toEqual(sent)
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`, `object:${saved.id}`, `document:${saved.id}`, `form:${TEMPLATE_ID}`, `delete:${OLD_ID}`])
  })

  it("saves nothing, not even the form sent with it, when the Word document is rejected or the form is not valid", async () => {
    state.formulario = SAVED_FORM
    storeOld()
    const renamed = { secciones: [{ ...SAVED_FORM.secciones[0], preguntas: [{ ...SAVED_FORM.secciones[0].preguntas[0], clave: "resumen" }] }] }

    const rejected = await withForm(await docx([sdt("Descripción", "formulario:descripcion")]), renamed)

    expect([rejected.status, rejected.body.errors]).toEqual([422, { documento: ["El campo «Descripción» no existe en el formulario ni en los datos del sistema"] }])
    const invalid = await call("put", `${BASE}/document`).field("formulario", "{no es json").attach("documento", await docx([sdt("Descripción", "formulario:descripcion")]), "plantilla.docx")
    expect([invalid.status, invalid.body.errors]).toEqual([422, { formulario: ["El formulario no es válido"] }])
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`])
    expect(state.formulario).toEqual(SAVED_FORM)
    expect(state.documento).toEqual(OLD_DOCUMENT)
    expect([...state.files.keys()]).toEqual([`private:${OLD_DOCUMENT.path}`])
  })

  it("accepts the cells of a table of the form, and rejects the ones it no longer has", async () => {
    const cuadricula = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "celda_a", kind: "texto", options: [], value: null } }] }] }] }] }
    const tabla = { clave: "libros", nombre: "Libros", tipo: "tabla", obligatoria: true, ajustes: { cuadricula } }
    state.formulario = { secciones: [{ ...SAVED_FORM.secciones[0], preguntas: [tabla] }] } as never

    expect((await upload(await docx([sdt("Autor", "formulario:libros/celda_a")]))).status).toBe(200)
    expect((await upload(await docx([sdt("Año", "formulario:libros/celda_b")]))).body.errors).toEqual({ documento: ["El campo «Año» no existe en el formulario ni en los datos del sistema"] })
  })

  it("accepts one mark for each option of a question, and rejects the ones it no longer has", async () => {
    const becas = { clave: "becas", nombre: "Becas", tipo: "opciones", obligatoria: true, ajustes: { opciones: ["Sí", "No"] } }
    state.formulario = { secciones: [{ ...SAVED_FORM.secciones[0], preguntas: [becas] }] } as never

    expect((await upload(await docx([sdt("Becas: X en «Sí»", "formulario:becas=Sí")]))).status).toBe(200)
    expect((await upload(await docx([sdt("Becas: X en «Quizá»", "formulario:becas=Quizá")]))).body.errors).toEqual({ documento: ["El campo «Becas: X en «Quizá»» no existe en el formulario ni en los datos del sistema"] })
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

describe("GET admin/template/{template}/document/editor", () => {
  it("returns the signed configuration of the Word editor, also with a process open, and saves nothing", async () => {
    state.locked = true

    const answer = await editor()

    expect([answer.status, answer.headers["cache-control"]]).toEqual([200, "no-store, private"])
    const { token, ...configuracion } = answer.body.configuracion
    const url = new URL(configuracion.document.url)
    expect(answer.body).toEqual({
      script: "/onlyoffice/web-apps/apps/api/documents/api.js",
      configuracion: {
        documentType: "word",
        document: {
          title: "Plantilla del sílabo.docx",
          fileType: "docx",
          key: expect.stringMatching(/^[A-Za-z0-9-]{1,100}$/),
          url: expect.stringMatching(/^http:\/\/api:8000\/api\/v1\/onlyoffice\/documento\?token=[\w-]+\.[\w-]+\.[\w-]+$/),
          permissions: { edit: true, download: true, print: false, comment: false, chat: false, review: false },
        },
        editorConfig: {
          mode: "edit",
          lang: "es",
          region: "es-ES",
          user: { id: makeUser().id, name: "Ana Pérez" },
          customization: { unit: "cm", compactHeader: true, autosave: false, comments: false, feedback: false, help: false, uiTheme: "theme-ueb" },
          plugins: { autostart: ["asc.{9D4A2B7E-6C31-4F58-8E0B-5A7C1D2E3F40}"], pluginsData: ["https://silabos.ueb.edu.ec/onlyoffice-campos/config.json"] },
        },
        token,
      },
    })
    expect(jwtContent(token)).toEqual(configuracion)
    expect(jwtContent(url.searchParams.get("token") ?? "")).toEqual({ uso: "documento", plantilla: TEMPLATE_ID, hoja: configuracion.document.key, exp: NOW + 600 })
    expect(state.sheets.get(configuracion.document.key)).toEqual({ plantilla: TEMPLATE_ID, cuadriculas: {}, documento: state.documento?.id ?? null })
    expect(state.writes).toEqual([])
  })

  it("gives every opening its own key, so each one starts from the last saved document", async () => {
    const keys = [(await editor()).body, (await editor()).body].map((body) => body.configuracion.document.key)

    expect(new Set(keys).size).toBe(2)
  })

  it("reads the saved document through the address it returns, without a session", async () => {
    storeOld()
    const url = new URL((await editor()).body.configuracion.document.url)

    const answer = await binary(request(app.getHttpServer()).get(`${url.pathname}${url.search}`))

    expect(answer.status).toBe(200)
    expect(Buffer.compare(answer.body as Buffer, OLD_BYTES)).toBe(0)
  })

  it.each(["", undefined])("answers 503 when the secret is %j", async (secret) => {
    vi.stubEnv("ONLYOFFICE_JWT_SECRET", secret)

    const answer = await editor()

    expect([answer.status, answer.body]).toEqual([503, { message: "El editor de Word no está disponible" }])
  })
})

describe("GET onlyoffice/documento", () => {
  it("returns the stored Word document with the token alone", async () => {
    storeOld()

    const answer = await binary(fromServer(`?token=${documentToken()}`))

    expect(answer.status).toBe(200)
    expect(answer.headers["content-type"]).toBe(DOCX_MIME)
    expect(answer.headers["cache-control"]).toBe("no-store, private")
    expect(answer.headers["set-cookie"]).toBeUndefined()
    expect(Buffer.compare(answer.body as Buffer, OLD_BYTES)).toBe(0)
  })

  it("opens a document written in another Spanish in the one of Spain, the only one with a spell checker", async () => {
    const zip = new JSZip()
    zip.file("word/document.xml", "<w:document/>")
    zip.file("word/styles.xml", '<w:lang w:val="es-EC"/>')
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await zip.generateAsync({ type: "nodebuffer" }))

    const answer = await binary(fromServer(`?token=${documentToken()}`))

    expect(await (await JSZip.loadAsync(answer.body as Buffer)).file("word/styles.xml")?.async("string")).toBe('<w:lang w:val="es-ES"/>')
    expect(state.writes).toEqual([])
  })

  it("says above a table when it comes out, and saving the document takes that away", async () => {
    const word = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`
    const zip = new JSZip()
    zip.file("word/document.xml", `<w:document ${word}><w:body><w:p/><w:tbl><w:tblPr><w:tblCaption w:val="{&quot;clave&quot;:&quot;formulario:con&quot;}"/></w:tblPr></w:tbl></w:body></w:document>`)
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await zip.generateAsync({ type: "nodebuffer" }))
    const common = { obligatoria: true }
    const preguntas = [
      { ...common, clave: "tiene", nombre: "¿Tiene?", tipo: "opciones", ajustes: { opciones: ["Sí", "No"] } },
      { ...common, clave: "con", nombre: "Indicadores", tipo: "tabla", ajustes: { cuadricula: { type: "table", content: [] } }, mostrar_si: { pregunta: "tiene", opciones: ["Sí"] } },
    ]
    state.templates.template = { ...goldenTemplate(), form: { secciones: [{ clave: "s", titulo: "S", preguntas }] } as unknown as TemplateForm }
    const xmlOf = async (bytes: Buffer) => (await JSZip.loadAsync(bytes)).file("word/document.xml")!.async("string")

    const opened = (await binary(fromServer(`?token=${documentToken()}`))).body as Buffer

    expect(await xmlOf(opened)).toMatch(/formulario:aviso:con.*Si .*¿Tiene\?.* es .*Sí.*<\/w:p><w:tbl>/)
    const saved = await upload(opened)
    expect([saved.status, saved.body.campos]).toEqual([200, []])
    const [written] = [...state.files.entries()].filter(([name]) => name !== `private:${OLD_DOCUMENT.path}`)
    expect(await xmlOf(written![1] as Buffer)).not.toContain("aviso")
  })

  it("answers 404 instead of a blank page when the stored file is gone, so that saving does not replace it", async () => {
    storeOld()
    state.files.clear()

    const answer = await fromServer(`?token=${documentToken()}`)

    expect([answer.status, answer.body]).toEqual([404, { message: "No hay documento guardado." }])
  })

  it("returns a blank A4 page while there is no document", async () => {
    const answer = await binary(fromServer(`?token=${documentToken()}`))

    expect([answer.status, answer.headers["content-type"]]).toEqual([200, DOCX_MIME])
    expect(Buffer.compare(answer.body as Buffer, await readFile(publicPath("plantilla/documento-a4.docx")))).toBe(0)
    const page = await (await JSZip.loadAsync(answer.body as Buffer)).file("word/document.xml")?.async("string")
    expect(page).toContain('<w:pgSz w:w="11906" w:h="16838"/>')
  })

  it.each([
    ["no token", () => ""],
    ["an empty token", () => "?token="],
    ["a changed signature", () => `?token=${documentToken().slice(0, -4)}AAAA`],
    ["another secret", () => `?token=${documentToken({}, "otra")}`],
    ["another template in the content", () => {
      const [header, , signature] = documentToken().split(".")
      return `?token=${header}.${documentToken({ plantilla: OLD_ID }).split(".")[1]}.${signature}`
    }],
    ["an expired token", () => `?token=${documentToken({ exp: NOW })}`],
    ["a token without expiration", () => `?token=${documentToken({ exp: undefined })}`],
    ["another use", () => `?token=${documentToken({ uso: "sesion" })}`],
    ["no use", () => `?token=${documentToken({ uso: undefined })}`],
    ["a template that is not an id", () => `?token=${documentToken({ plantilla: "1' or '1'='1" })}`],
    ["no template", () => `?token=${documentToken({ plantilla: undefined })}`],
    ["alg none", () => `?token=${Buffer.from('{"alg":"none"}').toString("base64url")}.${documentToken().split(".")[1]}.`],
  ])("answers 403 with %s and reads nothing", async (_reason, query) => {
    storeOld()

    const answer = await fromServer(query())

    expect([answer.status, answer.body]).toEqual([403, { message: "El enlace del documento no es válido o ya venció." }])
    expect(state.reads).toEqual([])
  })

  it("does not accept the token of the editor configuration", async () => {
    const { token } = (await editor()).body.configuracion

    expect((await fromServer(`?token=${token}`)).status).toBe(403)
  })

  it("answers 404 for a template that is no longer there", async () => {
    expect((await fromServer(`?token=${documentToken({ plantilla: OLD_ID })}`)).status).toBe(404)
  })

  it("answers 503 without a secret", async () => {
    vi.stubEnv("ONLYOFFICE_JWT_SECRET", "")

    const answer = await fromServer(`?token=${documentToken()}`)

    expect([answer.status, answer.body]).toEqual([503, { message: "El editor de Word no está disponible" }])
  })
})

describe("POST admin/template/{template}/document/editor", () => {
  const masked = (body: { configuracion: Record<string, unknown> & { document: Record<string, unknown> } }) => ({ ...body, configuracion: { ...body.configuracion, token: "", document: { ...body.configuracion.document, key: "", url: "" } } })

  it("answers like the GET, and opens the sheet with the alignment of the draft form sent, kept as the base of that sheet", async () => {
    state.formulario = unitsForm()
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await sheetDocx(unitsSheet("", "both")))

    const answer = await draftEditor({ formulario: unitsForm("center", "right") })

    expect([answer.status, answer.headers["cache-control"]]).toEqual([200, "no-store, private"])
    expect(masked(answer.body)).toEqual(masked((await editor()).body))
    const key = answer.body.configuracion.document.key
    const url = new URL(answer.body.configuracion.document.url)
    expect(key).toMatch(/^[A-Za-z0-9-]{1,100}$/)
    expect(jwtContent(url.searchParams.get("token") ?? "")).toEqual({ uso: "documento", plantilla: TEMPLATE_ID, hoja: key, exp: NOW + 600 })
    expect(state.sheets.get(key)).toEqual({ plantilla: TEMPLATE_ID, cuadriculas: { unidades: unitsGrid("center", "right") }, documento: state.documento?.id ?? null })
    const opened = await binary(request(app.getHttpServer()).get(`${url.pathname}${url.search}`))
    expect(await sheetAligns(opened.body as Buffer)).toEqual(["center", "right"])
    expect(state.formulario).toEqual(unitsForm())
    expect(state.writes).toEqual([])
  })

  it("opens with the saved form without a draft, or with a draft that has no table that can be read", async () => {
    state.formulario = unitsForm("right")
    const unreadable = { secciones: [{ preguntas: [{ clave: "unidades", tipo: "tabla", ajustes: { cuadricula: { type: "paragraph" } } }, { clave: 7, tipo: "tabla", ajustes: { cuadricula: unitsGrid("center") } }, { clave: "otra", tipo: "corta", ajustes: { cuadricula: unitsGrid("center") } }] }] }
    const saved = { plantilla: TEMPLATE_ID, cuadriculas: { unidades: unitsGrid("right") }, documento: state.documento?.id ?? null }

    for (const body of [undefined, { formulario: { secciones: "no" } }, { formulario: "basura" }, { formulario: unreadable }, [1, 2]]) {
      const answer = await draftEditor(body)
      expect(answer.status, JSON.stringify(body)).toBe(200)
      expect(state.sheets.get(answer.body.configuracion.document.key), JSON.stringify(body)).toEqual(saved)
    }
    const text = await call("post", `${BASE}/document/editor`).set("content-type", "application/json").send("no es JSON")
    expect([text.status, state.sheets.get(text.body.configuracion.document.key)]).toEqual([200, saved])
  })

  it("opens with the tables of a draft that is not complete yet, such as a question just added without a name", async () => {
    state.formulario = unitsForm()
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await sheetDocx(unitsSheet("", "both")))
    const [section] = unitsForm("center", "right").secciones
    const draft = { secciones: [{ ...section, titulo: "", preguntas: [...section!.preguntas, { clave: "nueva", nombre: "", tipo: "corta", obligatoria: true }, { clave: "rota", nombre: "Rota", tipo: "tabla", ajustes: { cuadricula: { type: "table", content: "no" } } }] }] }

    const answer = await draftEditor({ formulario: draft })

    expect(answer.status).toBe(200)
    const key = answer.body.configuracion.document.key
    expect(state.sheets.get(key)).toEqual({ plantilla: TEMPLATE_ID, cuadriculas: { unidades: unitsGrid("center", "right") }, documento: state.documento?.id ?? null })
    const url = new URL(answer.body.configuracion.document.url)
    expect(await sheetAligns((await binary(request(app.getHttpServer()).get(`${url.pathname}${url.search}`))).body as Buffer)).toEqual(["center", "right"])
    expect(state.formulario).toEqual(unitsForm())
  })

  it("still opens the editor when Redis does not answer", async () => {
    state.redisDown = true

    expect((await draftEditor({ formulario: unitsForm("center") })).status).toBe(200)
    expect((await editor()).status).toBe(200)
  })
})

describe("the alignment of the form tables between the form and the Word sheet", () => {
  const opening = async (draft: unknown = unitsForm()): Promise<string> => (await draftEditor({ formulario: draft })).body.configuracion.document.key

  it("is the one of the saved form when the sheet is opened without its base, or Redis does not answer", async () => {
    state.formulario = unitsForm("center", "justify")
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await sheetDocx(unitsSheet("right", "")))
    state.sheets.set(OTHER_SHEET, { plantilla: OLD_ID, cuadriculas: { unidades: unitsGrid("right", "right") } })

    for (const token of [documentToken(), documentToken({ hoja: OTHER_SHEET }), documentToken({ hoja: "*" })]) {
      const answer = await binary(fromServer(`?token=${token}`))
      expect([answer.status, await sheetAligns(answer.body as Buffer)]).toEqual([200, ["center", "both"]])
    }
    state.redisDown = true
    const answer = await binary(fromServer(`?token=${documentToken({ hoja: OTHER_SHEET })}`))
    expect([answer.status, await sheetAligns(answer.body as Buffer)]).toEqual([200, ["center", "both"]])
  })

  it("copies to the form what was aligned in the sheet, and keeps what changed only in the form", async () => {
    state.formulario = unitsForm()
    const key = await opening()
    state.formulario = unitsForm(undefined, "right")

    const saved = await uploadSheet(await sheetDocx(unitsSheet("center", "")), key)

    expect([saved.status, saved.body.avisos, saved.body.formulario_cambiado]).toEqual([200, [], true])
    expect(state.formulario).toEqual(unitsForm("center", "right"))
    expect(state.writes).toEqual([`lock:${TEMPLATE_ID}`, `object:${state.documento!.id}`, `document:${state.documento!.id}`, `form:${TEMPLATE_ID}`])
  })

  it("si el Word cambió después de abrir la hoja no lo pisa, y la misma hoja puede guardar varias veces", async () => {
    state.formulario = unitsForm()
    const [mine, theirs] = [await opening(), await opening()]
    const sheet = await sheetDocx(unitsSheet("", ""))
    expect((await uploadSheet(sheet, theirs)).status).toBe(200)
    expect((await uploadSheet(sheet, theirs)).status).toBe(200)
    const stored = state.documento
    const late = await uploadSheet(sheet, mine)
    expect([late.status, late.body.code]).toEqual([409, "cambio_simultaneo"])
    expect(state.documento).toEqual(stored)
  })

  it("follows the sheet across saves from the same opening: centered, then back to the left", async () => {
    state.formulario = unitsForm()
    const key = await opening()

    const centered = await uploadSheet(await sheetDocx(unitsSheet("center", "")), key)
    expect([centered.body.formulario_cambiado, state.formulario]).toEqual([true, unitsForm("center")])
    expect(state.sheets.get(key)).toEqual({ plantilla: TEMPLATE_ID, cuadriculas: { unidades: unitsGrid("center") }, documento: state.documento?.id ?? null })

    const back = await uploadSheet(await sheetDocx(unitsSheet("left", "")), key)
    expect([back.body.formulario_cambiado, state.formulario]).toEqual([true, unitsForm()])
    expect(state.sheets.get(key)).toEqual({ plantilla: TEMPLATE_ID, cuadriculas: { unidades: unitsGrid() }, documento: state.documento?.id ?? null })

    state.writes = []
    const again = await uploadSheet(await sheetDocx(unitsSheet("", "")), key)
    expect([again.body.formulario_cambiado, state.writes.filter((write) => write.startsWith("form:"))]).toEqual([false, []])
  })

  it("saves the document without its base, leaves the form as it is and says so", async () => {
    state.formulario = unitsForm()
    state.sheets.set(OTHER_SHEET, { plantilla: OLD_ID, cuadriculas: { unidades: unitsGrid() } })

    for (const hoja of [undefined, OTHER_SHEET, "6f1c2b3a-0000-4f60-8a7b-9c0d1e2f3a4b", "no es una clave"]) {
      state.documento = null
      const saved = await uploadSheet(await sheetDocx(unitsSheet("center", "right")), hoja)
      expect([saved.status, saved.body.avisos, saved.body.formulario_cambiado], String(hoja)).toEqual([200, [NO_SHEET_BASE], false])
      expect(state.documento).not.toBeNull()
    }
    const key = await opening()
    state.redisDown = true
    const saved = await uploadSheet(await sheetDocx(unitsSheet("center", "right")), key)
    expect([saved.status, saved.body.avisos, saved.body.formulario_cambiado]).toEqual([200, [NO_SHEET_BASE], false])
    expect(state.formulario).toEqual(unitsForm())
    expect(state.writes.filter((write) => write.startsWith("form:"))).toEqual([])
  })

  it("copies only the fields of a table whose shape changed in the sheet, and says which table", async () => {
    state.formulario = unitsForm()
    const key = await opening()

    const saved = await uploadSheet(await sheetDocx(unitsSheet("center", "right", `<w:tc><w:p>${jcOf("both")}<w:r><w:t>Nota</w:t></w:r></w:p></w:tc>`)), key)

    expect([saved.status, saved.body.avisos, saved.body.formulario_cambiado]).toEqual([200, ["La tabla «Unidades» de la hoja ya no coincide con el Formulario: su texto fijo no se alineó"], true])
    expect(state.formulario).toEqual(unitsForm(undefined, "right"))
  })

  it("is the one of the saved form in the PDF of the saved document", async () => {
    const sent = stubConverter()
    state.formulario = unitsForm("center")
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await sheetDocx(unitsSheet("", "right")))

    expect((await binary(call("get", `${BASE}/document/pdf`))).status).toBe(200)
    expect(await sheetAligns(Buffer.from(await sent[0]!.file.arrayBuffer()))).toEqual(["center", "left"])
  })
})

describe("GET admin/template/{template}/document/pdf", () => {
  it("answers 404 while there is no Word document", async () => {
    const sent = stubConverter()

    const answer = await call("get", `${BASE}/document/pdf`)

    expect([answer.status, answer.body]).toEqual([404, { message: "No hay documento guardado." }])
    expect(sent).toEqual([])
  })

  it("shows the stored document as a private PDF", async () => {
    const sent = stubConverter()
    storeOld()

    const answer = await binary(call("get", `${BASE}/document/pdf`))

    expect(answer.status).toBe(200)
    expect(answer.headers).toMatchObject({
      "content-type": "application/pdf",
      "content-disposition": "inline; filename=documento-plantilla.pdf",
      "cache-control": "no-store, private",
      "content-length": String(PDF.length),
    })
    expect(Buffer.compare(answer.body as Buffer, PDF)).toBe(0)
    expect(sent.map(({ url, file }) => [url, file.name])).toEqual([["http://collabora:9980/cool/convert-to/pdf", "documento-plantilla.docx"]])
    expect(Buffer.compare(Buffer.from(await sent[0].file.arrayBuffer()), OLD_BYTES)).toBe(0)
  })

  it("sends the stored format without the text of its fields", async () => {
    const sent = stubConverter()
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await sheetDocx(unitsSheet()))

    expect((await binary(call("get", `${BASE}/document/pdf`))).status).toBe(200)

    const xml = await (await JSZip.loadAsync(Buffer.from(await sent[0]!.file.arrayBuffer()))).file("word/document.xml")!.async("string")
    expect(xml).toContain("Unidad")
    expect(xml).toContain("<w:t></w:t>")
    expect(xml).not.toContain("<w:t>Nombre</w:t>")
  })

  it("says the preview could not be prepared when the converter fails or is not configured", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    storeOld()
    const failed = { message: "No se pudo preparar la vista previa" }
    const answers = [() => new Response("nope", { status: 500 }), () => new Response("<html>"), () => Promise.reject(new Error("ECONNREFUSED"))]
    for (const answer of answers) {
      stubConverter(answer)
      const got = await call("get", `${BASE}/document/pdf`)
      expect([got.status, got.body]).toEqual([503, failed])
    }
    expect(warn).toHaveBeenCalledTimes(answers.length)

    vi.stubEnv("COLLABORA_URL", "")
    const sent = stubConverter()
    const got = await call("get", `${BASE}/document/pdf`)
    expect([got.status, got.body]).toEqual([503, failed])
    expect(sent).toEqual([])
  })
})

const EXAMPLE_GRID = {
  type: "table",
  content: [
    {
      type: "tableRow",
      attrs: { repeat: { id: "fila" } },
      content: [
        { type: "tableCell", attrs: alignAttrs(), content: [{ type: "paragraph", content: [{ type: "text", text: "Tema" }] }] },
        { type: "tableCell", attrs: alignAttrs(), content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "tema", kind: "texto", options: [], value: null, joinable: true } }] }] },
        { type: "tableCell", attrs: alignAttrs(), content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "horas", kind: "numero", options: [], value: null } }] }] },
      ],
    },
  ],
}
const exampleQuestion = (clave: string, nombre: string, rest: Record<string, unknown>) => ({ clave, nombre, obligatoria: true, ...rest })
const EXAMPLE_FORM = {
  secciones: [
    {
      clave: "datos",
      titulo: "Datos",
      ia_puede_leer: false,
      preguntas: [
        exampleQuestion("practicas", "Prácticas", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"] } }),
        exampleQuestion("con", "Con prácticas", { tipo: "corta", mostrar_si: { pregunta: "practicas", opciones: ["Sí"] } }),
        exampleQuestion("sin", "Sin prácticas", { tipo: "corta", mostrar_si: { pregunta: "practicas", opciones: ["No"] } }),
        exampleQuestion("modalidad", "Modalidad", { tipo: "opciones", ajustes: { opciones: ["Presencial", "En línea"] } }),
        exampleQuestion("plataforma", "Plataforma", { tipo: "corta", mostrar_si: { pregunta: "modalidad", opciones: ["En línea"] } }),
        exampleQuestion("unidades", "Unidades", { tipo: "tabla", ajustes: { cuadricula: EXAMPLE_GRID } }),
      ],
    },
  ],
}
async function exampleSheet(): Promise<Buffer> {
  const zip = new JSZip()
  const cells = ["Tema", "Horas"].map((alias) => `<w:tc><w:p>${sdt(alias, `formulario:unidades/${alias.toLowerCase()}`)}</w:p></w:tc>`).join("")
  const table = `<w:tbl>${unitsCaption}<w:tr><w:tc><w:p><w:r><w:t>Tema</w:t></w:r></w:p></w:tc>${cells}</w:tr></w:tbl>`
  const fields = [sdt("Con", "formulario:con"), sdt("Sin", "formulario:sin"), sdt("Plataforma", "formulario:plataforma"), sdt("Carrera", "sistema:nombre_carrera")].map((field) => `<w:p>${field}</w:p>`).join("")
  zip.file("word/document.xml", `<w:document ${WORD}><w:body>${fields}${table}<w:p/></w:body></w:document>`)
  return zip.generateAsync({ type: "nodebuffer" })
}

const sentText = async (file: File): Promise<string> => (await (await JSZip.loadAsync(Buffer.from(await file.arrayBuffer()))).file("word/document.xml")!.async("string")).replace(/<[^>]+>/g, "|").replace(/\|+/g, "|")

describe("GET admin/template/{template}/document/example", () => {
  it("lists a choice for each question another one depends on", async () => {
    state.formulario = EXAMPLE_FORM

    const answer = await call("get", `${BASE}/document/example`)

    expect(answer.status).toBe(200)
    expect(answer.body).toEqual({
      casos: [
        { clave: "practicas", nombre: "Prácticas", opciones: [{ valor: "Sí", etiqueta: "Sí" }, { valor: "No", etiqueta: "No" }], por_omision: "Sí" },
        { clave: "modalidad", nombre: "Modalidad", opciones: [{ valor: "Presencial", etiqueta: "Presencial" }, { valor: "En línea", etiqueta: "En línea" }], por_omision: "Presencial" },
      ],
    })
  })

  it("lists no choices when no question is conditional", async () => {
    state.formulario = SAVED_FORM

    expect((await call("get", `${BASE}/document/example`)).body).toEqual({ casos: [] })
  })
})

describe("POST admin/template/{template}/document/example/pdf", () => {
  it("answers 404 while there is no Word document and sends nothing to the converter", async () => {
    const sent = stubConverter()
    state.formulario = EXAMPLE_FORM

    const answer = await call("post", `${BASE}/document/example/pdf`, { casos: {} })

    expect([answer.status, answer.body]).toEqual([404, { message: "No hay documento guardado." }])
    expect(sent).toEqual([])
  })

  it("shows the stored document filled with example answers, as a private PDF, with the first option of each case by default", async () => {
    const sent = stubConverter()
    state.formulario = EXAMPLE_FORM
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await exampleSheet())

    const answer = await binary(call("post", `${BASE}/document/example/pdf`))

    expect(answer.status).toBe(200)
    expect(answer.headers).toMatchObject({ "content-type": "application/pdf", "content-disposition": "inline; filename=documento-plantilla-ejemplo.pdf", "cache-control": "no-store, private", "content-length": String(PDF.length) })
    expect(Buffer.compare(answer.body as Buffer, PDF)).toBe(0)
    expect(sent.map(({ url, file }) => [url, file.name])).toEqual([["http://collabora:9980/cool/convert-to/pdf", "documento-plantilla.docx"]])
    const text = await sentText(sent[0]!.file)
    expect(text).toContain("Ejemplo de Con prácticas")
    expect(text).not.toContain("Ejemplo de Sin prácticas")
    expect(text).not.toContain("Ejemplo de Plataforma")
    expect(text).toContain("Software")
    expect(["Tema de ejemplo 1", "Tema de ejemplo 3"].every((line) => text.includes(line))).toBe(true)
    expect(text.match(/Tema de ejemplo/g)).toHaveLength(2)
  })

  it("repeats the repeatable rows three times and joins the cells of the second one", async () => {
    const sent = stubConverter()
    state.formulario = EXAMPLE_FORM
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await exampleSheet())

    await binary(call("post", `${BASE}/document/example/pdf`, { casos: {} }))

    const xml = await (await JSZip.loadAsync(Buffer.from(await sent[0]!.file.arrayBuffer()))).file("word/document.xml")!.async("string")
    expect(xml.match(/<w:tr>/g)).toHaveLength(3)
    expect([...xml.matchAll(/<w:vMerge w:val="(\w+)"\/>/g)].map(([, kind]) => kind)).toEqual(["restart", "continue"])
  })

  it("follows the chosen cases: the questions that depend on them show up or go away", async () => {
    const sent = stubConverter()
    state.formulario = EXAMPLE_FORM
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await exampleSheet())

    await binary(call("post", `${BASE}/document/example/pdf`, { casos: { practicas: "No", modalidad: "En línea", otra: "x" } }))

    const text = await sentText(sent[0]!.file)
    expect(text).toContain("Ejemplo de Sin prácticas")
    expect(text).toContain("Ejemplo de Plataforma")
    expect(text).not.toContain("Ejemplo de Con prácticas")
  })

  it("rejects cases that are not text and sends nothing", async () => {
    const sent = stubConverter()
    storeOld()

    const answer = await call("post", `${BASE}/document/example/pdf`, { casos: { practicas: 1 } })

    expect(answer.status).toBe(422)
    expect(Object.keys(answer.body.errors)).toEqual(["casos.practicas"])
    expect(sent).toEqual([])
  })

  it("says the preview could not be prepared when the converter fails or is not configured", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    state.formulario = EXAMPLE_FORM
    storeOld()
    state.files.set(`private:${OLD_DOCUMENT.path}`, await exampleSheet())
    const failed = { message: "No se pudo preparar la vista previa" }
    stubConverter(() => new Response("nope", { status: 500 }))

    const got = await call("post", `${BASE}/document/example/pdf`, { casos: {} })
    expect([got.status, got.body]).toEqual([503, failed])
    expect(warn).toHaveBeenCalledTimes(1)

    vi.stubEnv("COLLABORA_URL", "")
    const sent = stubConverter()
    const unset = await call("post", `${BASE}/document/example/pdf`, { casos: {} })
    expect([unset.status, unset.body]).toEqual([503, failed])
    expect(sent).toEqual([])
  })

  it("leaves the plain PDF of the stored document as it was", async () => {
    const sent = stubConverter()
    state.formulario = EXAMPLE_FORM
    storeOld()

    expect((await binary(call("get", `${BASE}/document/pdf`))).status).toBe(200)
    expect(Buffer.compare(Buffer.from(await sent[0]!.file.arrayBuffer()), OLD_BYTES)).toBe(0)
  })
})

describe("form and document routes", () => {
  it("keep the form and the document while a syllabus process is open", async () => {
    state.locked = true
    state.formulario = SAVED_FORM
    const reason = "El proceso de sílabos está abierto y la plantilla no se guardó. Páuselo en «Periodos académicos», desde otra pestaña, y vuelva a guardar: lo que escribió sigue en esta pantalla"
    const locked = { message: reason, errors: { process: [reason] } }

    const form = await call("put", `${BASE}/form`, { formulario: FORM })
    const document = await upload(await docx([sdt("Descripción", "formulario:descripcion")]))

    expect([form.status, form.body]).toEqual([422, locked])
    expect([document.status, document.body]).toEqual([422, locked])
    expect(state.writes).toEqual([])
    expect(state.files.size).toBe(0)
  })

  it("belong to Administration only", async () => {
    stubConverter()
    const bytes = await docx([sdt("Carrera", "sistema:nombre_carrera")])
    const calls = [() => call("get", `${BASE}/form`), () => call("put", `${BASE}/form`, { formulario: FORM }), () => call("post", `${BASE}/form/preview`, { formulario: FORM }), () => upload(bytes), () => download(), () => editor(), () => draftEditor({ formulario: FORM }), () => call("get", `${BASE}/document/pdf`), () => call("get", `${BASE}/document/example`), () => call("post", `${BASE}/document/example/pdf`, { casos: {} })]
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
    expect((await editor(false)).status).toBe(401)
    expect((await draftEditor({ formulario: FORM }, false)).status).toBe(401)
    expect((await call("get", `${BASE}/document/pdf`, undefined, false)).status).toBe(401)
    expect((await call("get", `${BASE}/document/example`, undefined, false)).status).toBe(401)
    expect((await call("post", `${BASE}/document/example/pdf`, { casos: {} }, false)).status).toBe(401)
    expect(state.writes).toEqual([])
    expect([...state.files.keys()]).toEqual(files)
  })
})
