// @vitest-environment node
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { createRateLimiter } from "../http/throttle"
import { createStorageWriter, type StorageWriter } from "../http/storageWriter"
import { failSupportDocumentView, prepareSupportDocumentView, type SupportDocumentViewDeps, type SupportDocumentViewStore } from "./supportDocumentView"
import {
  destroySupportDocument,
  downloadSupportDocument,
  setSupportDocumentAiReading,
  storeSupportDocument,
  updateSupportDocument,
  viewSupportDocument,
  type StoredObjectInput,
  type SupportDocumentInput,
  type SupportDocumentWriteDeps,
  type SupportDocumentWriteStore,
} from "./supportDocumentWrites"

const PDF = "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"
const OTHER_CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c6aa"
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const fixture = (name: string) => readFileSync(path.join(__dirname, "..", "files", "__fixtures__", "files", name))

let world: FakeWorld
let root: string
let storage: StorageWriter
let documents: Map<string, SupportDocumentInput>
let objects: Map<string, StoredObjectInput>
let readings: Map<string, boolean>
let dispatched: string[]
let texted: string[]
let outlined: string[]
let ids: number
let converted: { filename: string; content: Buffer }[]
let converterEnabled: boolean

const store = (): SupportDocumentWriteStore => ({
  careerActive: async (id) => [CAREER, OTHER_CAREER].includes(id),
  documentCareer: async (id) => documents.get(id)?.careerId ?? null,
  careerNames: async (id) => ({ faculty: "Ciencias Administrativas", career: id === CAREER ? "Software" : "Turismo" }),
  documentFolder: async (id) => {
    const stored = objects.get(documents.get(id)?.objectId ?? "")?.path
    return stored === undefined ? null : path.dirname(stored)
  },
  storedPaths: async (prefix) => [...objects.values()].map((object) => object.path).filter((stored) => stored.startsWith(prefix)),
  async readable(id) {
    const document = documents.get(id)
    if (!document) return null
    const preview = document.previewId === null ? null : (objects.get(document.previewId) ?? null)
    const original = objects.get(document.objectId) ?? null
    return {
      id,
      careerId: document.careerId,
      title: document.title,
      view: document.view,
      preview: preview && { disk: preview.disk, path: preview.path },
      original: original && { disk: original.disk, path: original.path, name: original.name, mime: original.mime },
    }
  },
  async transaction(work) {
    const after: (() => unknown)[] = []
    const staged = { documents: new Map(documents), objects: new Map(objects), readings: new Map(readings) }
    const result = await work(
      {
        insertObject: async (row) => void staged.objects.set(row.id, row),
        insertDocument: async (row) => void staged.documents.set(row.id, row),
        async lockDocument(id) {
          const document = staged.documents.get(id)
          return document ? { id, careerId: document.careerId, objectId: document.objectId, previewId: document.previewId } : null
        },
        updateDocument: async (id, changes) => {
          const { file, ...rest } = changes
          staged.documents.set(id, { ...(staged.documents.get(id) as SupportDocumentInput), ...rest, ...(file ?? {}) })
        },
        objects: async (list) => list.flatMap((id) => (staged.objects.has(id) ? [{ disk: staged.objects.get(id)!.disk, path: staged.objects.get(id)!.path }] : [])),
        setAiReading: async (id, readable) => void staged.readings.set(id, readable),
        deleteDocument: async (id) => void staged.documents.delete(id),
        deleteObjects: async (list) => list.forEach((id) => staged.objects.delete(id)),
      },
      (callback) => void after.push(callback),
    )
    documents = staged.documents
    objects = staged.objects
    readings = staged.readings
    for (const callback of after) await callback()
    return result
  },
})

const deps = (): SupportDocumentWriteDeps => ({
  bridge: fakeDeps(world),
  store: store(),
  storage,
  limiter: createRateLimiter(),
  now: () => NOW,
  newDocumentId: () => `0000000${++ids}-81b0-45fa-b5a4-70f744af0244`,
  newObjectId: () => `01a1c5bc-0000-7000-8000-00000000000${ids}`,
  dispatchView: async (id) => void dispatched.push(id),
  dispatchText: async (id) => void texted.push(id),
  dispatchOutline: async (id, originalId) => void outlined.push(`${id}:${originalId}`),
  maxPostSize: 32 * 1024 * 1024,
})

const viewStore = (): SupportDocumentViewStore => ({
  async pending(id) {
    const document = documents.get(id)
    if (!document || document.view !== "pendiente") return null
    const original = objects.get(document.objectId) as StoredObjectInput
    return { objectId: original.id, disk: original.disk, path: original.path, name: original.name, ownerId: original.ownerId }
  },
  async markWithoutView(id, originalId) {
    const document = documents.get(id)
    if (originalId !== undefined && document?.objectId !== originalId) return
    if (document?.view === "pendiente") documents.set(id, { ...document, view: "sin_vista" })
  },
  async transaction(work) {
    return work({
      lockPending: async (id, originalId) => documents.get(id)?.view === "pendiente" && documents.get(id)?.objectId === originalId,
      insertObject: async (row) => void objects.set(row.id, row),
      markReady: async (id, previewId) => void documents.set(id, { ...(documents.get(id) as SupportDocumentInput), previewId, view: "lista" }),
    })
  },
})

const viewDeps = (): SupportDocumentViewDeps => ({
  store: viewStore(),
  storage,
  converterEnabled: () => converterEnabled,
  convertFile: async (content, filename) => {
    converted.push({ content, filename })
    return Buffer.from(PDF)
  },
  newObjectId: () => "01a1c5bc-0000-7000-8000-0000000000ff",
  dispatchText: async (id) => void texted.push(id),
  now: () => NOW,
  warn: () => undefined,
})

function asRole(role: string, careerId: string | null = CAREER) {
  world.assignments = [makeAssignment({ role, careerId })]
}

function request(method: string, url: string, body?: BodyInit, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost:3000${url}`, {
    method,
    body,
    headers: { accept: "application/json", referer: "http://localhost:3000/coordinacion", cookie, "x-csrf-token": golden.csrfToken, ...headers },
  })
}

function upload(title: string | null, file: { name: string; content: Buffer | string } | null, extra: Record<string, string> = {}): Request {
  const form = new FormData()
  if (title !== null) form.append("title", title)
  if (file !== null) form.append("file", new File([typeof file.content === "string" ? file.content : new Uint8Array(file.content)], file.name))
  for (const [name, value] of Object.entries(extra)) form.append(name, value)
  return request("POST", "/api/v1/coordination/support-documents", form)
}

async function read(response: Response): Promise<{ status: number; text: string }> {
  return { status: response.status, text: await response.text() }
}

beforeEach(() => {
  world = { sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]), users: [makeUser()], assignments: [] }
  root = mkdtempSync(path.join(tmpdir(), "silabos-apoyo-"))
  storage = createStorageWriter(root)
  documents = new Map()
  objects = new Map()
  readings = new Map()
  dispatched = []
  texted = []
  outlined = []
  ids = 0
  converted = []
  converterEnabled = true
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("POST /api/v1/coordination/support-documents", () => {
  it("lets the coordinator upload a PDF that teachers of the career view", async () => {
    asRole("coordinador")
    const response = await read(await storeSupportDocument(upload("  Proyecto   de carrera ", { name: "proyecto.pdf", content: PDF }), deps()))
    const id = "00000001-81b0-45fa-b5a4-70f744af0244"
    expect(response).toEqual({
      status: 201,
      text: `{"message":"Documento subido.","document":{"id":"${id}","title":"Proyecto de carrera","size":${PDF.length},"view":"lista","uploaded_at":"2027-01-15T08:00:00+00:00","ai_readable":true}}`,
    })
    const stored = "documentos-apoyo/ciencias-administrativas/software/proyecto-de-carrera/original.pdf"
    expect(readFileSync(storage.path("private", stored), "latin1")).toBe(PDF)
    expect(statSync(storage.path("private", stored)).mode & 0o777).toBe(0o600)
    expect(statSync(path.dirname(storage.path("private", stored))).mode & 0o777).toBe(0o700)
    expect([...objects.values()]).toEqual([
      {
        id: "01a1c5bc-0000-7000-8000-000000000001",
        disk: "private",
        path: stored,
        name: "proyecto.pdf",
        mime: "application/pdf",
        size: PDF.length,
        sha256: createHash("sha256").update(PDF).digest("hex"),
        classification: "documento_apoyo",
        ownerId: golden.userId,
        storedAt: NOW,
      },
    ])
    expect(documents.get(id)).toMatchObject({ careerId: CAREER, title: "Proyecto de carrera", previewId: "01a1c5bc-0000-7000-8000-000000000001", view: "lista", uploadedBy: golden.userId })
    expect(dispatched).toEqual([])
    expect(texted).toEqual([id])

    asRole("docente")
    const view = await viewSupportDocument(request("GET", `/api/v1/support-documents/${id}/view`), id, deps())
    expect(view.status).toBe(200)
    expect(view.headers.get("content-type")).toBe("application/pdf")
    expect(view.headers.get("content-disposition")).toBe("inline; filename=proyecto-de-carrera.pdf")
    expect(view.headers.get("cache-control")).toBe("no-store, private")
    expect(Buffer.from(await view.arrayBuffer()).toString("latin1")).toBe(PDF)
  })

  it("guarda cada documento en una carpeta con el nombre de su facultad, su carrera y su título; si el título se repite, la segunda lleva -2", async () => {
    asRole("coordinador")
    await storeSupportDocument(upload("Reglamento", { name: "a.pdf", content: PDF }), deps())
    ids++
    await storeSupportDocument(upload("Reglamento", { name: "b.pdf", content: PDF }), deps())

    expect([...objects.values()].map((object) => object.path)).toEqual([
      "documentos-apoyo/ciencias-administrativas/software/reglamento/original.pdf",
      "documentos-apoyo/ciencias-administrativas/software/reglamento-2/original.pdf",
    ])
  })

  it("converts Word documents to PDF for the view", async () => {
    asRole("coordinador")
    const created = JSON.parse((await read(await storeSupportDocument(upload("Habilidades blandas", { name: "habilidades.docx", content: fixture("habilidades.docx") }), deps()))).text)
    const id = created.document.id as string
    expect(created.document.view).toBe("pendiente")
    expect(dispatched).toEqual([id])
    expect(texted).toEqual([])
    expect(objects.get("01a1c5bc-0000-7000-8000-000000000001")?.mime).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document")

    await prepareSupportDocumentView(id, viewDeps())
    expect(converted.map((call) => call.filename)).toEqual(["documento.docx"])
    const document = documents.get(id) as SupportDocumentInput
    expect(document.view).toBe("lista")
    const preview = objects.get(document.previewId as string) as StoredObjectInput
    expect(preview).toMatchObject({ classification: "documento_apoyo_vista", name: "habilidades.pdf", mime: "application/pdf", path: "documentos-apoyo/ciencias-administrativas/software/habilidades-blandas/vista.pdf" })
    expect(readFileSync(storage.path("private", preview.path), "latin1")).toBe(PDF)
    expect(texted).toEqual([id])
    expect((await viewSupportDocument(request("GET", `/api/v1/support-documents/${id}/view`), id, deps())).status).toBe(200)
  })

  it("still saves a PDF when its text reading cannot be queued", async () => {
    asRole("coordinador")
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const failing = { ...deps(), dispatchText: async () => Promise.reject(new Error("cola caída")) }
    const response = await storeSupportDocument(upload("Proyecto", { name: "proyecto.pdf", content: PDF }), failing)
    expect(response.status).toBe(201)
    expect(documents.size).toBe(1)
    expect(warned).toHaveBeenCalledWith("No se pudo encolar la lectura del texto del documento de apoyo.", { documento_apoyo_id: "00000001-81b0-45fa-b5a4-70f744af0244", error: "cola caída" })
    warned.mockRestore()
  })

  it("leaves the document without a view when there is no converter", async () => {
    converterEnabled = false
    asRole("coordinador")
    const id = JSON.parse((await read(await storeSupportDocument(upload("Habilidades", { name: "habilidades.docx", content: fixture("habilidades.docx") }), deps()))).text).document.id as string
    await prepareSupportDocumentView(id, viewDeps())
    expect(documents.get(id)?.view).toBe("sin_vista")
    expect(await read(await viewSupportDocument(request("GET", `/api/v1/support-documents/${id}/view`), id, deps()))).toEqual({ status: 404, text: '{"message":""}' })
  })

  it("marks the view as missing when the job fails for good", async () => {
    asRole("coordinador")
    const id = JSON.parse((await read(await storeSupportDocument(upload("Plan", { name: "plan.docx", content: fixture("habilidades.docx") }), deps()))).text).document.id as string
    await failSupportDocumentView(id, new Error("caído"), viewDeps())
    expect(documents.get(id)?.view).toBe("sin_vista")
  })

  it("answers in Spanish when the request is above the server limit", async () => {
    asRole("coordinador")
    const response = await storeSupportDocument(request("POST", "/api/v1/coordination/support-documents", "x", { "content-length": String(33 * 1024 * 1024) }), deps())
    expect(await read(response)).toEqual({ status: 413, text: '{"message":"El archivo es demasiado grande."}' })
  })

  it("rejects other formats and requires a title", async () => {
    asRole("coordinador")
    expect(await read(await storeSupportDocument(upload("", { name: "notas.txt", content: "texto" }), deps()))).toEqual({
      status: 422,
      text: '{"message":"Escriba el nombre del documento. (y 1 error más)","errors":{"title":["Escriba el nombre del documento."],"file":["Use un PDF o un Word."]}}',
    })
    for (const name of ["workbook.xlsx", "workbook.xls"]) {
      expect(JSON.parse((await read(await storeSupportDocument(upload("Malla", { name, content: fixture(name) }), deps()))).text).errors.file).toEqual(["Use un PDF o un Word."])
    }
    expect(await read(await storeSupportDocument(upload("Disfrazado", { name: "notas.pdf", content: "texto" }), deps()))).toMatchObject({ status: 422 })
    expect(await read(await storeSupportDocument(upload("Sin archivo", null), deps()))).toEqual({
      status: 422,
      text: '{"message":"Elija el archivo.","errors":{"file":["Elija el archivo."]}}',
    })
    expect(await read(await storeSupportDocument(upload("Texto", null, { file: "no es archivo" }), deps()))).toEqual({
      status: 422,
      text: '{"message":"El campo archivo debe ser un archivo. (y 1 error más)","errors":{"file":["El campo archivo debe ser un archivo.","Use un PDF o un Word."]}}',
    })
    expect(await read(await storeSupportDocument(upload("x".repeat(181), { name: "a.pdf", content: PDF }), deps()))).toEqual({
      status: 422,
      text: '{"message":"El nombre no puede pasar de 180 caracteres.","errors":{"title":["El nombre no puede pasar de 180 caracteres."]}}',
    })
    expect(documents.size).toBe(0)
    expect(objects.size).toBe(0)
  })

  it("lets only the career coordinator manage, and hides documents of other careers", async () => {
    asRole("docente")
    expect(await read(await storeSupportDocument(upload("Intento", { name: "a.pdf", content: PDF }), deps()))).toEqual({ status: 403, text: '{"message":""}' })
    expect(await read(await storeSupportDocument(upload("Datos", { name: "datos.docx", content: fixture("habilidades.docx") }), deps()))).toEqual({ status: 403, text: '{"message":""}' })

    asRole("coordinador", OTHER_CAREER)
    const other = JSON.parse((await read(await storeSupportDocument(upload("Ajeno", { name: "ajeno.pdf", content: PDF }), deps()))).text).document.id as string
    asRole("docente")
    expect(await read(await viewSupportDocument(request("GET", `/api/v1/support-documents/${other}/view`), other, deps()))).toEqual({ status: 404, text: '{"message":""}' })
    asRole("bibliotecario", null)
    expect(await read(await viewSupportDocument(request("GET", `/api/v1/support-documents/${other}/view`), other, deps()))).toEqual({ status: 403, text: '{"message":""}' })
    asRole("coordinador")
    expect(await read(await destroySupportDocument(request("DELETE", `/api/v1/coordination/support-documents/${other}`), other, deps()))).toEqual({ status: 404, text: '{"message":""}' })
    expect(documents.has(other)).toBe(true)
  })

  it("refuses an upload sent from another origin", async () => {
    asRole("coordinador")
    const form = new FormData()
    form.append("title", "Desde otro sitio")
    form.append("file", new File([PDF], "a.pdf"))
    expect((await storeSupportDocument(request("POST", "/api/v1/coordination/support-documents", form, { origin: "https://evil.example" }), deps())).status).toBe(401)
    expect((await storeSupportDocument(upload("Desde la aplicación", { name: "a.pdf", content: PDF }), deps())).status).toBe(201)
  })
})

describe("/api/v1/admin/careers/{career}/support-documents", () => {
  const base = (career: string) => `/api/v1/admin/careers/${career}/support-documents`
  const form = (career: string) => {
    const body = new FormData()
    body.append("title", "Reglamento")
    body.append("file", new File([PDF], "a.pdf"))
    return request("POST", base(career), body)
  }
  const add = async () => {
    asRole("administrador", null)
    return JSON.parse((await read(await storeSupportDocument(form(OTHER_CAREER), deps(), OTHER_CAREER))).text).document.id as string
  }

  it("lets the administrator upload, rename, hide from the assistant and remove a document of the career in the address", async () => {
    const id = await add()
    expect(documents.get(id)?.careerId).toBe(OTHER_CAREER)

    const body = new FormData()
    body.append("title", "Reglamento nuevo")
    expect((await updateSupportDocument(request("POST", `${base(OTHER_CAREER)}/${id}`, body), id, deps(), OTHER_CAREER)).status).toBe(200)
    expect(documents.get(id)?.title).toBe("Reglamento nuevo")

    const reading = request("PATCH", `${base(OTHER_CAREER)}/${id}/ai-reading`, JSON.stringify({ ai_readable: false }), { "content-type": "application/json" })
    expect((await setSupportDocumentAiReading(reading, id, deps(), OTHER_CAREER)).status).toBe(200)
    expect(readings.get(id)).toBe(false)

    expect((await destroySupportDocument(request("DELETE", `${base(OTHER_CAREER)}/${id}`), id, deps(), OTHER_CAREER)).status).toBe(200)
    expect(documents.has(id)).toBe(false)
  })

  it("does not touch a document through the address of another career", async () => {
    const id = await add()
    expect((await destroySupportDocument(request("DELETE", `${base(CAREER)}/${id}`), id, deps(), CAREER)).status).toBe(404)
    expect(documents.has(id)).toBe(true)
  })

  it.each(["coordinador", "docente"])("answers 403 to a %s on the administration routes", async (role) => {
    const id = await add()
    asRole(role)
    expect((await storeSupportDocument(form(CAREER), deps(), CAREER)).status).toBe(403)
    expect((await storeSupportDocument(form(OTHER_CAREER), deps(), OTHER_CAREER)).status).toBe(403)
    expect((await destroySupportDocument(request("DELETE", `${base(OTHER_CAREER)}/${id}`), id, deps(), OTHER_CAREER)).status).toBe(403)
    expect(documents.size).toBe(1)
  })

  it("keeps the administrator out of the coordination routes", async () => {
    asRole("administrador", null)
    expect((await storeSupportDocument(upload("Sin carrera", { name: "a.pdf", content: PDF }), deps())).status).toBe(403)
    expect(documents.size).toBe(0)
  })
})

describe("DELETE /api/v1/coordination/support-documents/{document}", () => {
  it("removes the document, its files and its folder from the server", async () => {
    asRole("coordinador")
    const id = JSON.parse((await read(await storeSupportDocument(upload("Para borrar", { name: "b.docx", content: fixture("habilidades.docx") }), deps()))).text).document.id as string
    await prepareSupportDocumentView(id, viewDeps())
    const document = documents.get(id) as SupportDocumentInput
    const paths = [objects.get(document.objectId)?.path, objects.get(document.previewId as string)?.path] as string[]
    for (const file of paths) expect(await storage.exists("private", file)).toBe(true)

    expect(await read(await destroySupportDocument(request("DELETE", `/api/v1/coordination/support-documents/${id}`), id, deps()))).toEqual({ status: 200, text: '{"message":"Documento eliminado."}' })

    expect(documents.has(id)).toBe(false)
    expect(objects.size).toBe(0)
    for (const file of paths) expect(await storage.exists("private", file)).toBe(false)
    expect(await storage.exists("private", path.posix.dirname(paths[0]))).toBe(false)
  })

  it("answers the router 404 for a malformed id and Laravel's model 404 for an unknown document", async () => {
    asRole("coordinador")
    expect((await destroySupportDocument(request("DELETE", "/api/v1/coordination/support-documents/x"), "x", deps())).status).toBe(404)
    const missing = "01a1c5bc-79ca-7331-8f0f-000000000000"
    expect(await read(await destroySupportDocument(request("DELETE", `/api/v1/coordination/support-documents/${missing}`), missing, deps()))).toEqual({
      status: 404,
      text: '{"message":"No se encontró el registro."}',
    })
  })
})

describe("PATCH /api/v1/coordination/support-documents/{document}/ai-reading", () => {
  const INVALID = '{"message":"Indique si la IA puede leer el documento.","errors":{"ai_readable":["Indique si la IA puede leer el documento."]}}'
  const reading = (id: string, body: unknown) =>
    request("PATCH", `/api/v1/coordination/support-documents/${id}/ai-reading`, JSON.stringify(body), { "content-type": "application/json" })
  const uploaded = async () => JSON.parse((await read(await storeSupportDocument(upload("Reglamento", { name: "r.pdf", content: PDF }), deps()))).text).document.id as string

  it("lets the coordinator turn the AI reading of a document off and on again", async () => {
    asRole("coordinador")
    const id = await uploaded()

    expect(await read(await setSupportDocumentAiReading(reading(id, { ai_readable: false }), id, deps()))).toEqual({ status: 200, text: '{"message":"La IA ya no leerá el documento."}' })
    expect(readings.get(id)).toBe(false)
    expect(await read(await setSupportDocumentAiReading(reading(id, { ai_readable: true }), id, deps()))).toEqual({ status: 200, text: '{"message":"La IA leerá el documento."}' })
    expect(readings.get(id)).toBe(true)
  })

  it("queues the index of the current file when the AI reading is turned on, not when it is turned off", async () => {
    asRole("coordinador")
    const id = await uploaded()
    const file = documents.get(id)!.objectId

    await setSupportDocumentAiReading(reading(id, { ai_readable: false }), id, deps())
    expect(outlined).toEqual([])
    await setSupportDocumentAiReading(reading(id, { ai_readable: true }), id, deps())
    expect(outlined).toEqual([`${id}:${file}`])
  })

  it("still turns the AI reading on when the index cannot be queued", async () => {
    asRole("coordinador")
    const id = await uploaded()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)

    const response = await setSupportDocumentAiReading(reading(id, { ai_readable: true }), id, { ...deps(), dispatchOutline: async () => Promise.reject(new Error("Redis no responde")) })

    expect(await read(response)).toEqual({ status: 200, text: '{"message":"La IA leerá el documento."}' })
    expect(readings.get(id)).toBe(true)
    expect(warn).toHaveBeenCalledWith("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: id, error: "Redis no responde" })
    warn.mockRestore()
  })

  it("does not queue the index when the value is rejected", async () => {
    asRole("coordinador")
    const id = await uploaded()

    await setSupportDocumentAiReading(reading(id, { ai_readable: "sí" }), id, deps())
    asRole("docente")
    await setSupportDocumentAiReading(reading(id, { ai_readable: true }), id, deps())

    expect(outlined).toEqual([])
  })

  it("rejects a value that is not true or false and leaves the document as it was", async () => {
    asRole("coordinador")
    const id = await uploaded()

    for (const body of [{}, { ai_readable: "no" }, { ai_readable: null }, { ai_readable: 0 }]) {
      expect(await read(await setSupportDocumentAiReading(reading(id, body), id, deps()))).toEqual({ status: 422, text: INVALID })
    }
    expect(readings.has(id)).toBe(false)
  })

  it("answers 403 to a teacher and 404 to the coordinator of another career", async () => {
    asRole("coordinador")
    const id = await uploaded()

    asRole("docente")
    expect(await read(await setSupportDocumentAiReading(reading(id, { ai_readable: false }), id, deps()))).toEqual({ status: 403, text: '{"message":""}' })
    asRole("coordinador", OTHER_CAREER)
    expect((await setSupportDocumentAiReading(reading(id, { ai_readable: false }), id, deps())).status).toBe(404)
    expect(readings.has(id)).toBe(false)
  })

  it("answers the router 404 for a malformed id and the model 404 for an unknown document", async () => {
    asRole("coordinador")
    expect((await setSupportDocumentAiReading(reading("x", { ai_readable: false }), "x", deps())).status).toBe(404)
    const missing = "01a1c5bc-79ca-7331-8f0f-000000000000"
    expect(await read(await setSupportDocumentAiReading(reading(missing, { ai_readable: false }), missing, deps()))).toEqual({
      status: 404,
      text: '{"message":"No se encontró el registro."}',
    })
  })
})

describe("POST /api/v1/coordination/support-documents/{document}", () => {
  const ID = "00000001-81b0-45fa-b5a4-70f744af0244"
  const URL = `/api/v1/coordination/support-documents/${ID}`
  const base = "documentos-apoyo/ciencias-administrativas/software/guia"

  function change(title: string, file: { name: string; content: Buffer | string } | null = null): Request {
    const form = new FormData()
    form.append("title", title)
    if (file !== null) form.append("file", new File([typeof file.content === "string" ? file.content : new Uint8Array(file.content)], file.name))
    return request("POST", URL, form)
  }
  const update = async (body: Request) => {
    ids++
    return read(await updateSupportDocument(body, ID, deps()))
  }
  const exists = (stored: string) => {
    try {
      statSync(storage.path("private", stored))
      return true
    } catch {
      return false
    }
  }
  const current = () => documents.get(ID) as SupportDocumentInput
  const currentPath = () => objects.get(current().objectId)!.path

  beforeEach(async () => {
    asRole("coordinador")
    await storeSupportDocument(upload("Guía", { name: "guia.pdf", content: PDF }), deps())
  })

  it("cambia solo el nombre y conserva el archivo", async () => {
    const before = current().objectId
    expect(await update(change("  Guía   nueva "))).toEqual({ status: 200, text: '{"message":"Documento actualizado."}' })
    expect(current()).toMatchObject({ title: "Guía nueva", objectId: before, view: "lista", uploadedAt: NOW })
    expect(exists(`${base}/original.pdf`)).toBe(true)
  })

  it("reemplaza el archivo, borra el anterior y no repite el documento", async () => {
    const before = current().objectId
    const replaced = `${PDF}\n%nuevo`
    expect((await update(change("Guía", { name: "nuevo.pdf", content: replaced }))).status).toBe(200)
    expect(documents.size).toBe(1)
    expect(current().objectId).not.toBe(before)
    expect(objects.has(before)).toBe(false)
    expect(objects.size).toBe(1)
    expect(readFileSync(storage.path("private", currentPath()), "latin1")).toBe(replaced)
    expect(exists(`${base}/original.pdf`)).toBe(false)
    expect((await read(await destroySupportDocument(request("DELETE", URL), ID, deps()))).status).toBe(200)
    expect(objects.size).toBe(0)
    expect(exists(base)).toBe(false)
  })

  it("al subir un Word vuelve a preparar la vista, y la tarea del archivo anterior no la pisa", async () => {
    await update(change("Guía", { name: "primero.docx", content: fixture("habilidades.docx") }))
    const first = current().objectId
    const stale = dispatched.length
    await update(change("Guía", { name: "segundo.docx", content: fixture("habilidades.docx") }))
    expect(dispatched.length).toBe(stale + 1)
    expect(current()).toMatchObject({ view: "pendiente", previewId: null })
    await prepareSupportDocumentView(ID, viewDeps(), first)
    await failSupportDocumentView(ID, new Error("archivo borrado"), viewDeps(), first)
    expect(current().view).toBe("pendiente")
    expect(converted).toEqual([])
    await prepareSupportDocumentView(ID, viewDeps(), current().objectId)
    expect(current().view).toBe("lista")
  })

  it("encola la vista nueva y conserva el archivo nuevo aunque falle el borrado del anterior", async () => {
    await update(change("Guía", { name: "primero.docx", content: fixture("habilidades.docx") }))
    const previousPath = currentPath()
    dispatched = []
    const working = storage
    storage = {
      ...working,
      delete: async () => {
        throw new Error("disco ocupado")
      },
    }
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    ids++
    const response = await read(await updateSupportDocument(change("Guía", { name: "segundo.docx", content: fixture("habilidades.docx") }), ID, deps()))
    expect(response.status).toBe(200)
    expect(dispatched).toEqual([ID])
    expect(currentPath()).not.toBe(previousPath)
    expect(exists(currentPath())).toBe(true)
    expect(warned).toHaveBeenCalledWith("No se pudo borrar el archivo anterior de un documento de apoyo.", { documento_apoyo_id: ID, error: "disco ocupado" })
    warned.mockRestore()
  })

  it("no borra el archivo ya guardado si falla un paso posterior a la confirmación", async () => {
    ids++
    const failing = { ...deps(), dispatchView: async () => Promise.reject(new Error("cola caída")) }
    expect((await updateSupportDocument(change("Guía", { name: "nuevo.docx", content: fixture("habilidades.docx") }), ID, failing)).status).toBe(500)
    expect(current().view).toBe("pendiente")
    expect(exists(currentPath())).toBe(true)
  })

  it("rechaza un nombre vacío o un archivo no permitido sin cambiar nada", async () => {
    const before = { ...current() }
    expect((await update(change("   "))).status).toBe(422)
    expect((await update(change("Guía", { name: "malo.txt", content: "hola" }))).status).toBe(422)
    expect(current()).toEqual(before)
  })

  it("solo la coordinación de esa carrera puede actualizarlo", async () => {
    const before = { ...current() }
    asRole("docente")
    expect((await update(change("Otro"))).status).toBe(403)
    asRole("coordinador", OTHER_CAREER)
    expect((await update(change("Otro"))).status).toBe(404)
    expect(current()).toEqual(before)
  })
})

describe("GET /api/v1/support-documents/{document}/download", () => {
  const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  const download = (id: string) => downloadSupportDocument(request("GET", `/api/v1/support-documents/${id}/download`), id, deps())
  const uploaded = async (title: string, name: string): Promise<string> =>
    JSON.parse((await read(await storeSupportDocument(upload(title, { name, content: fixture("habilidades.docx") }), deps()))).text).document.id as string

  it("gives the career teacher and coordinator the original file of a document without a view, with its own name", async () => {
    converterEnabled = false
    asRole("coordinador")
    const id = await uploaded("Malla", "Malla ñandú (2026).docx")
    await prepareSupportDocumentView(id, viewDeps())
    expect(documents.get(id)?.view).toBe("sin_vista")

    for (const role of ["docente", "coordinador"]) {
      asRole(role)
      const response = await download(id)
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toBe(DOCX)
      expect(response.headers.get("content-disposition")).toBe(`attachment; filename="malla-nandu-2026.docx"; filename*=UTF-8''Malla%20%C3%B1and%C3%BA%20%282026%29.docx`)
      expect(response.headers.get("cache-control")).toBe("no-store, private")
      expect(response.headers.get("x-content-type-options")).toBe("nosniff")
      expect(Buffer.from(await response.arrayBuffer()).equals(fixture("habilidades.docx"))).toBe(true)
    }
  })

  it("also gives the original while the view is still pending", async () => {
    asRole("coordinador")
    const id = await uploaded("Horario", "horario.docx")
    expect(documents.get(id)?.view).toBe("pendiente")
    asRole("docente")
    expect((await download(id)).status).toBe(200)
  })

  it("hides documents of other careers and refuses roles without career documents", async () => {
    asRole("coordinador", OTHER_CAREER)
    const id = await uploaded("Ajeno", "ajeno.docx")
    asRole("docente")
    expect(await read(await download(id))).toEqual({ status: 404, text: '{"message":""}' })
    asRole("coordinador")
    expect(await read(await download(id))).toEqual({ status: 404, text: '{"message":""}' })
    asRole("bibliotecario", null)
    expect(await read(await download(id))).toEqual({ status: 403, text: '{"message":""}' })
  })

  it("lets the administrator download a document of any career", async () => {
    asRole("coordinador", OTHER_CAREER)
    const id = await uploaded("Ajeno", "ajeno.docx")
    asRole("administrador", null)
    expect((await download(id)).status).toBe(200)
  })

  it("answers 404 in Spanish for an unknown document or a file missing from storage", async () => {
    asRole("docente")
    const missing = "01a1c5bc-79ca-7331-8f0f-000000000000"
    expect(await read(await download(missing))).toEqual({ status: 404, text: '{"message":"No se encontró el registro."}' })
    expect((await downloadSupportDocument(request("GET", "/api/v1/support-documents/x/download"), "x", deps())).status).toBe(404)

    asRole("coordinador")
    const id = await uploaded("Borrado", "borrado.docx")
    await storage.delete("private", objects.get(documents.get(id)!.objectId)!.path)
    asRole("docente")
    expect(await read(await download(id))).toEqual({ status: 404, text: '{"message":"No se encontró el archivo."}' })
  })
})
