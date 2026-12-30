// @vitest-environment node
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import golden from "../http/__fixtures__/laravel-golden.json"
import { createStorageWriter, type StorageWriter } from "../http/storageWriter"
import { createRateLimiter } from "../http/throttle"
import { fakeSupportStore, type FakeSupportDocuments } from "./supportDocumentTesting"
import {
  destroyCareerDocument,
  destroyInstitutionalDocument,
  downloadSupportDocument,
  processSupportDocument,
  uploadCareerDocument,
  uploadInstitutionalDocument,
  viewSupportDocument,
  type SupportDocumentWriteDeps,
} from "./supportDocumentWrites"

const PDF = "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"
const OTHER_CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c6aa"
const PROJECT = "a0000000-0000-4000-8000-000000000001"
const SKILLS = "a0000000-0000-4000-8000-000000000002"
const RULES = "a0000000-0000-4000-8000-000000000003"
const UNKNOWN = "a0000000-0000-4000-8000-00000000000f"
const FIRST = "00000001-81b0-45fa-b5a4-70f744af0244"
const FOLDER = "documentos-apoyo/ciencias-administrativas/software/proyecto-de-carrera"
const STAMP = "2027-01-15-03-00-00"
const EMPTY_FORBIDDEN = { status: 403, text: '{"message":""}' }
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const fixture = (name: string) => readFileSync(path.join(__dirname, "..", "files", "__fixtures__", "files", name))

let world: FakeWorld
let data: FakeSupportDocuments
let root: string
let storage: StorageWriter
let outlined: [string, string][]
let ids: number

const deps = (over: Partial<SupportDocumentWriteDeps> = {}): SupportDocumentWriteDeps => ({
  bridge: fakeDeps(world),
  store: fakeSupportStore(data),
  storage,
  limiter: createRateLimiter(),
  now: () => NOW,
  newDocumentId: () => `0000000${ids}-81b0-45fa-b5a4-70f744af0244`,
  newObjectId: () => `01a1c5bc-0000-7000-8000-00000000000${++ids}`,
  dispatchOutline: async (id, objectId) => void outlined.push([id, objectId]),
  opens: async () => true,
  stages: async (documents) => documents.map(({ indexed }) => (indexed ? "listo" : "en_cola")),
  maxPostSize: 32 * 1024 * 1024,
  ...over,
})

function asRole(role: string, careerId: string | null = CAREER) {
  world.assignments = [makeAssignment({ role, careerId })]
}

function request(method: string, url: string, body?: BodyInit, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost:3000${url}`, { method, body, headers: { accept: "application/json", referer: "http://localhost:3000/coordinacion", cookie, "x-csrf-token": golden.csrfToken, ...headers } })
}

type SentFile = { name: string; content: Buffer | string }

function form(file: SentFile | null): FormData {
  const body = new FormData()
  if (file !== null) body.append("file", new File([typeof file.content === "string" ? file.content : new Uint8Array(file.content)], file.name))
  return body
}

const own = (type: string, career = world.assignments[0]?.careerId ?? CAREER) => `/api/v1/coordination/support-documents/${type}?career=${career}`
const ofCareer = (career: string, type: string) => `/api/v1/admin/careers/${career}/support-documents/${type}`
const ofAll = (type: string) => `/api/v1/admin/support-document-types/${type}/document`

const pdf = (content = PDF, name = "proyecto.pdf"): SentFile => ({ name, content })
const upload = (type = PROJECT, file: SentFile | null = pdf(), over: Partial<SupportDocumentWriteDeps> = {}) => uploadCareerDocument(request("POST", own(type), form(file)), type, deps(over))
const uploadToAll = (type = RULES, file: SentFile | null = pdf(PDF, "reglamento.pdf")) => uploadInstitutionalDocument(request("POST", ofAll(type), form(file)), type, deps())
const view = (id: string) => viewSupportDocument(request("GET", `/api/v1/support-documents/${id}/view`), id, deps())
const download = (id: string) => downloadSupportDocument(request("GET", `/api/v1/support-documents/${id}/download`), id, deps())
const read = async (response: Response) => ({ status: response.status, text: await response.text() })
const stored = (id: string) => data.objects.get(data.documents.get(id)!.objectId)!
const exists = (relative: string) => storage.exists("private", relative)

beforeEach(() => {
  world = { sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]), users: [makeUser()], assignments: [] }
  root = mkdtempSync(path.join(tmpdir(), "silabos-apoyo-"))
  storage = createStorageWriter(root)
  data = {
    careers: [CAREER, OTHER_CAREER],
    types: new Map([
      [PROJECT, { id: PROJECT, name: "Proyecto de carrera", hint: null, institutional: false }],
      [SKILLS, { id: SKILLS, name: "Habilidades blandas", hint: null, institutional: false }],
      [RULES, { id: RULES, name: "Reglamento de evaluación", hint: null, institutional: true }],
    ]),
    documents: new Map(),
    objects: new Map(),
  }
  outlined = []
  ids = 0
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("uploading the document of a career", () => {
  it("stores the PDF of the coordinator under the name of its type and queues its reading", async () => {
    asRole("coordinador")
    expect(await read(await upload())).toEqual({
      status: 201,
      text: `{"message":"Documento subido.","document":{"id":"${FIRST}","title":"Proyecto de carrera","file_name":"proyecto.pdf","size":${PDF.length},"stage":"en_cola","uploaded_at":"2027-01-15T08:00:00+00:00"}}`,
    })
    const file = `${FOLDER}/${STAMP}-000001.pdf`
    expect(readFileSync(storage.path("private", file), "latin1")).toBe(PDF)
    expect(statSync(storage.path("private", file)).mode & 0o777).toBe(0o600)
    expect(statSync(path.dirname(storage.path("private", file))).mode & 0o777).toBe(0o700)
    expect([...data.objects.values()]).toEqual([
      {
        id: "01a1c5bc-0000-7000-8000-000000000001",
        disk: "private",
        path: file,
        name: "proyecto.pdf",
        mime: "application/pdf",
        size: PDF.length,
        sha256: createHash("sha256").update(PDF).digest("hex"),
        classification: "documento_apoyo",
        ownerId: golden.userId,
        storedAt: NOW,
      },
    ])
    expect([...data.documents.values()]).toEqual([{ id: FIRST, typeId: PROJECT, careerId: CAREER, objectId: "01a1c5bc-0000-7000-8000-000000000001", uploadedBy: golden.userId, uploadedAt: NOW }])
    expect(outlined).toEqual([[FIRST, "01a1c5bc-0000-7000-8000-000000000001"]])
  })

  it("replaces the file when the career already has one: a single document, without the old file", async () => {
    asRole("coordinador")
    await upload()
    const before = stored(FIRST)
    const answer = await read(await upload(PROJECT, pdf(`${PDF}\n%nuevo`, "nuevo.pdf")))

    expect(answer.status).toBe(200)
    expect(JSON.parse(answer.text)).toMatchObject({ message: "Documento actualizado.", document: { id: FIRST, file_name: "nuevo.pdf", stage: "en_cola" } })
    expect(data.documents.size).toBe(1)
    expect([...data.objects.values()].map(({ name }) => name)).toEqual(["nuevo.pdf"])
    expect(await exists(before.path)).toBe(false)
    expect(readFileSync(storage.path("private", stored(FIRST).path), "latin1")).toBe(`${PDF}\n%nuevo`)
    expect(outlined.map(([id]) => id)).toEqual([FIRST, FIRST])
    expect(outlined[0][1]).not.toBe(outlined[1][1])
  })

  it("keeps a file per type and per career", async () => {
    asRole("coordinador")
    await upload(PROJECT)
    await upload(SKILLS)
    asRole("coordinador", OTHER_CAREER)
    await upload(PROJECT)

    expect([...data.objects.values()].map((object) => object.path)).toEqual([
      `${FOLDER}/${STAMP}-000001.pdf`,
      `documentos-apoyo/ciencias-administrativas/software/habilidades-blandas/${STAMP}-000002.pdf`,
      `documentos-apoyo/ciencias-administrativas/turismo/proyecto-de-carrera/${STAMP}-000003.pdf`,
    ])
  })

  it("only takes a PDF of up to 5 MB", async () => {
    asRole("coordinador")
    const refused = async (file: SentFile | null) => {
      const answer = await read(await upload(PROJECT, file))
      return [answer.status, JSON.parse(answer.text).errors]
    }
    expect(await refused(null)).toEqual([422, { file: ["Elija el archivo."] }])
    for (const name of ["habilidades.docx", "workbook.xlsx"]) expect(await refused({ name, content: fixture(name) })).toEqual([422, { file: ["Suba un PDF."] }])
    expect(await refused({ name: "disfrazado.pdf", content: fixture("habilidades.docx") })).toEqual([422, { file: ["Suba un PDF."] }])
    expect(await refused({ name: "proyecto.docx", content: PDF })).toEqual([422, { file: ["Suba un PDF."] }])
    expect(await refused({ name: "enorme.pdf", content: Buffer.concat([Buffer.from(PDF), Buffer.alloc(5 * 1024 * 1024)]) })).toEqual([422, { file: ["El archivo no puede superar los 5 MB."] }])
    expect(data.documents.size + data.objects.size + outlined.length).toBe(0)
    expect((await upload(PROJECT, { name: "justo.pdf", content: Buffer.concat([Buffer.from(PDF), Buffer.alloc(5 * 1024 * 1024 - Buffer.byteLength(PDF))]) })).status).toBe(201)
  })

  it("refuses a damaged PDF, of a career or of the institution, and keeps the one that was there", async () => {
    const DAMAGED = "El PDF está dañado o incompleto y no se puede abrir. Descárguelo o expórtelo de nuevo y vuelva a subirlo."
    const opened: Buffer[] = []
    const over = { opens: async (bytes: Buffer) => (opened.push(bytes), false) }
    asRole("coordinador")
    await upload()
    const refused = await upload(PROJECT, pdf(PDF.slice(0, 20)), over)
    expect([refused.status, (await refused.json()).errors]).toEqual([422, { file: [DAMAGED] }])
    expect(opened.map(String)).toEqual([PDF.slice(0, 20)])
    expect(readFileSync(storage.path("private", stored(FIRST).path), "latin1")).toBe(PDF)

    asRole("administrador", null)
    const institutional = await uploadInstitutionalDocument(request("POST", ofAll(RULES), form(pdf())), RULES, deps(over))
    expect([institutional.status, (await institutional.json()).errors]).toEqual([422, { file: [DAMAGED] }])
    expect([data.documents.size, data.objects.size, outlined.length]).toEqual([1, 1, 1])
  })

  it("answers in Spanish when the request is above the server limit", async () => {
    asRole("coordinador")
    const response = await uploadCareerDocument(request("POST", own(PROJECT), "x", { "content-length": String(33 * 1024 * 1024) }), PROJECT, deps())
    expect(await read(response)).toEqual({ status: 413, text: '{"message":"El archivo es demasiado grande."}' })
  })

  it("answers 404 for a type that Administration removed", async () => {
    asRole("coordinador")
    expect(await read(await upload(UNKNOWN))).toEqual({ status: 404, text: '{"message":"No se encontró el registro."}' })
    expect(data.objects.size).toBe(0)
  })

  it("leaves no file behind when the type disappears while it uploads", async () => {
    asRole("coordinador")
    const store = fakeSupportStore(data)
    const answer = await upload(PROJECT, pdf(), { store: { ...store, transaction: (work) => store.transaction((tx, after) => work({ ...tx, lockType: async () => null }, after)) } })
    expect(answer.status).toBe(404)
    expect(data.documents.size + data.objects.size).toBe(0)
    expect(await exists(`${FOLDER}/${STAMP}-000001.pdf`)).toBe(false)
  })

  it("never deletes the file of someone who uploaded the same document at the same moment", async () => {
    asRole("coordinador")
    const store = fakeSupportStore(data)
    const late = { ...store, transaction: async () => {
      await upload(PROJECT, pdf(`${PDF}\n%primero`))
      throw new Error("conflicto")
    } }
    const failed = vi.spyOn(console, "error").mockImplementation(() => undefined)
    expect((await upload(PROJECT, pdf(`${PDF}\n%segundo`), { store: late })).status).toBe(500)
    failed.mockRestore()

    const [first] = [...data.documents.keys()]
    expect(readFileSync(storage.path("private", stored(first).path), "latin1")).toBe(`${PDF}\n%primero`)
    expect(await exists(`${FOLDER}/${STAMP}-000001.pdf`)).toBe(false)
  })

  it("still saves the PDF when its reading cannot be queued or the old file cannot be deleted", async () => {
    asRole("coordinador")
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    expect((await upload(PROJECT, pdf(), { dispatchOutline: async () => Promise.reject(new Error("cola caída")) })).status).toBe(201)
    expect(warned).toHaveBeenLastCalledWith("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: FIRST, error: "cola caída" })

    const busy = { ...storage, delete: async () => Promise.reject(new Error("disco ocupado")) }
    expect((await upload(PROJECT, pdf(PDF, "nuevo.pdf"), { storage: busy })).status).toBe(200)
    expect(warned).toHaveBeenLastCalledWith("No se pudo borrar un archivo de documentos de apoyo.", { ruta_archivo: `${FOLDER}/${STAMP}-000001.pdf`, error: "disco ocupado" })
    expect(outlined).toHaveLength(1)
    expect(await exists(stored(FIRST).path)).toBe(true)
    warned.mockRestore()
  })

  it("refuses teachers and requests sent from another site", async () => {
    asRole("docente")
    expect(await read(await upload())).toEqual(EMPTY_FORBIDDEN)
    asRole("coordinador")
    expect((await uploadCareerDocument(request("POST", own(PROJECT), form(pdf()), { origin: "https://evil.example" }), PROJECT, deps())).status).toBe(401)
    expect(data.documents.size).toBe(0)
  })

  it("changes nothing when the screen shows a career that is no longer the active one", async () => {
    asRole("coordinador", OTHER_CAREER)
    await upload()
    const stale = { status: 409, text: '{"message":"La carrera activa cambió en otra pestaña. Recargue la página."}' }
    for (const address of [own(PROJECT, CAREER), "/api/v1/coordination/support-documents/" + PROJECT]) {
      expect(await read(await uploadCareerDocument(request("POST", address, form(pdf(PDF, "ajeno.pdf"))), PROJECT, deps()))).toEqual(stale)
      expect(await read(await destroyCareerDocument(request("DELETE", address), PROJECT, deps()))).toEqual(stale)
    }
    expect([...data.objects.values()].map(({ name }) => name)).toEqual(["proyecto.pdf"])
  })

  it("limits a person to 20 uploads per minute", async () => {
    asRole("coordinador")
    const limiter = createRateLimiter()
    const statuses = []
    for (let time = 0; time < 21; time++) statuses.push((await upload(PROJECT, null, { limiter })).status)
    expect(statuses.slice(0, 20)).toEqual(Array(20).fill(422))
    expect(statuses[20]).toBe(429)
  })
})

describe("the documents of a career managed by the administrator", () => {
  it("uploads and deletes through the address of the career", async () => {
    asRole("administrador", null)
    expect((await uploadCareerDocument(request("POST", ofCareer(OTHER_CAREER, PROJECT), form(pdf())), PROJECT, deps(), OTHER_CAREER)).status).toBe(201)
    expect(data.documents.get(FIRST)?.careerId).toBe(OTHER_CAREER)
    expect((await destroyCareerDocument(request("DELETE", ofCareer(CAREER, PROJECT)), PROJECT, deps(), CAREER)).status).toBe(404)
    expect((await destroyCareerDocument(request("DELETE", ofCareer(OTHER_CAREER, PROJECT)), PROJECT, deps(), OTHER_CAREER)).status).toBe(200)
    expect(data.documents.size).toBe(0)
  })

  it("keeps other roles out of it, and the administrator out of the coordination address", async () => {
    for (const role of ["coordinador", "docente"]) {
      asRole(role)
      expect((await uploadCareerDocument(request("POST", ofCareer(CAREER, PROJECT), form(pdf())), PROJECT, deps(), CAREER)).status).toBe(403)
    }
    asRole("administrador", null)
    expect((await upload()).status).toBe(403)
    expect(data.documents.size).toBe(0)
  })
})

describe("an institutional document", () => {
  it("is uploaded once by the administrator and read by every career", async () => {
    asRole("administrador", null)
    expect((await uploadToAll()).status).toBe(201)
    expect(data.documents.get(FIRST)).toMatchObject({ typeId: RULES, careerId: null })
    expect(stored(FIRST).path).toBe(`documentos-apoyo/institucional/reglamento-de-evaluacion/${STAMP}-000001.pdf`)
    expect((await view(FIRST)).status).toBe(200)

    for (const [role, career] of [["docente", CAREER], ["coordinador", CAREER], ["docente", OTHER_CAREER]] as const) {
      asRole(role, career)
      expect((await view(FIRST)).status).toBe(200)
      expect((await download(FIRST)).status).toBe(200)
    }
    asRole("bibliotecario", null)
    expect(await read(await view(FIRST))).toEqual(EMPTY_FORBIDDEN)
    asRole("docente", "01a1c5bc-79ca-7331-8f0f-66d63f61cfff")
    expect(await read(await view(FIRST))).toEqual(EMPTY_FORBIDDEN)
  })

  it("cannot be changed by the coordination, not even through its own address", async () => {
    asRole("administrador", null)
    await uploadToAll()
    asRole("coordinador")
    const refused = { status: 403, text: '{"message":"La carga de este documento corresponde a Administración."}' }
    expect(await read(await upload(RULES))).toEqual(refused)
    expect(await read(await destroyCareerDocument(request("DELETE", own(RULES)), RULES, deps()))).toEqual(refused)
    expect((await uploadToAll()).status).toBe(403)
    expect((await destroyInstitutionalDocument(request("DELETE", ofAll(RULES)), RULES, deps())).status).toBe(403)
    expect(stored(FIRST).name).toBe("reglamento.pdf")
    expect(data.objects.size).toBe(1)
  })

  it("does not take the file of a type that each career uploads", async () => {
    asRole("administrador", null)
    expect(await read(await uploadToAll(PROJECT))).toEqual({ status: 403, text: '{"message":"La carga de este documento corresponde a cada carrera."}' })
    expect(data.documents.size).toBe(0)
  })

  it("is replaced and deleted by the administrator", async () => {
    asRole("administrador", null)
    await uploadToAll()
    expect((await uploadToAll(RULES, pdf(PDF, "reglamento-2027.pdf"))).status).toBe(200)
    expect(data.documents.size).toBe(1)
    const { path: file } = stored(FIRST)
    expect((await destroyInstitutionalDocument(request("DELETE", ofAll(RULES)), RULES, deps())).status).toBe(200)
    expect(data.documents.size + data.objects.size).toBe(0)
    expect(await exists(file)).toBe(false)
  })
})

describe("deleting the document of a career", () => {
  it("removes the document and its file, and keeps its type", async () => {
    asRole("coordinador")
    await upload()
    const { path: file } = stored(FIRST)
    expect(await read(await destroyCareerDocument(request("DELETE", own(PROJECT)), PROJECT, deps()))).toEqual({ status: 200, text: '{"message":"Documento eliminado."}' })
    expect(data.documents.size + data.objects.size).toBe(0)
    expect(await exists(file)).toBe(false)
    expect(data.types.has(PROJECT)).toBe(true)
  })

  it("answers 404 when the career has none, without touching the one of another career", async () => {
    asRole("coordinador", OTHER_CAREER)
    await upload()
    asRole("coordinador")
    expect(await read(await destroyCareerDocument(request("DELETE", own(PROJECT)), PROJECT, deps()))).toEqual({ status: 404, text: '{"message":"No se encontró el registro."}' })
    expect((await destroyCareerDocument(request("DELETE", own("x")), "x", deps())).status).toBe(404)
    expect(data.documents.size).toBe(1)
  })
})

describe("reading a document", () => {
  it("shows the PDF with the name of its type and downloads it with its own name", async () => {
    asRole("coordinador")
    await upload(PROJECT, pdf(PDF, "Proyecto ñandú (2026).pdf"))
    for (const role of ["docente", "coordinador"]) {
      asRole(role)
      const shown = await view(FIRST)
      expect(shown.status).toBe(200)
      expect(shown.headers.get("content-type")).toBe("application/pdf")
      expect(shown.headers.get("content-disposition")).toBe("inline; filename=proyecto-de-carrera.pdf")
      expect(shown.headers.get("cache-control")).toBe("no-store, private")
      expect(Buffer.from(await shown.arrayBuffer()).toString("latin1")).toBe(PDF)

      const saved = await download(FIRST)
      expect(saved.headers.get("content-disposition")).toBe(`attachment; filename="proyecto-nandu-2026.pdf"; filename*=UTF-8''Proyecto%20%C3%B1and%C3%BA%20%282026%29.pdf`)
      expect(saved.headers.get("x-content-type-options")).toBe("nosniff")
      expect(Buffer.from(await saved.arrayBuffer()).toString("latin1")).toBe(PDF)
    }
  })

  it("hides the documents of other careers, except to the administrator", async () => {
    asRole("coordinador", OTHER_CAREER)
    await upload()
    for (const role of ["docente", "coordinador"]) {
      asRole(role)
      for (const answer of [await view(FIRST), await download(FIRST)]) expect(await read(answer)).toEqual({ status: 404, text: '{"message":""}' })
    }
    asRole("bibliotecario", null)
    expect(await read(await download(FIRST))).toEqual(EMPTY_FORBIDDEN)
    asRole("administrador", null)
    expect((await download(FIRST)).status).toBe(200)
  })

  it("answers 404 in Spanish for an unknown document or a file missing from storage", async () => {
    asRole("docente")
    expect(await read(await download(UNKNOWN))).toEqual({ status: 404, text: '{"message":"No se encontró el registro."}' })
    expect((await downloadSupportDocument(request("GET", "/api/v1/support-documents/x/download"), "x", deps())).status).toBe(404)

    asRole("coordinador")
    await upload()
    await storage.delete("private", stored(FIRST).path)
    expect(await read(await download(FIRST))).toEqual({ status: 404, text: '{"message":"No se encontró el archivo."}' })
  })
})

describe("processing again a document the AI could not read", () => {
  const unread: SupportDocumentWriteDeps["stages"] = async (documents) => documents.map(({ originalId }) => (outlined.filter(([, objectId]) => objectId === originalId).length > 1 ? "en_cola" : "sin_lectura"))
  const again = (id: string, over: Partial<SupportDocumentWriteDeps> = {}) => processSupportDocument(request("POST", `/api/v1/support-documents/${id}/process`), id, deps({ stages: unread, ...over }))

  it("queues it for whoever uploads it: the coordinator of its career, or Administration", async () => {
    asRole("coordinador")
    await upload()
    const object = data.documents.get(FIRST)!.objectId
    expect(await read(await again(FIRST))).toEqual({ status: 200, text: '{"message":"El documento se está procesando de nuevo.","stage":"en_cola"}' })
    expect(outlined).toEqual([[FIRST, object], [FIRST, object]])

    asRole("administrador", null)
    outlined.pop()
    expect((await again(FIRST)).status).toBe(200)
    await uploadToAll()
    const [common] = [...data.documents.values()].filter(({ careerId }) => careerId === null)
    expect((await again(common!.id)).status).toBe(200)
    expect(outlined).toHaveLength(4)
  })

  it("does not queue it twice while it waits, nor when it is ready", async () => {
    asRole("coordinador")
    await upload()
    for (const stage of ["en_cola", "leyendo", "listo"] as const) {
      expect(await read(await again(FIRST, { stages: async () => [stage] }))).toEqual({ status: 200, text: `{"message":"El documento ya se procesó o está en espera.","stage":"${stage}"}` })
    }
    expect(outlined).toHaveLength(1)
  })

  it("is refused to teachers, to another career, for an institutional one to Coordination, and for one that does not exist", async () => {
    asRole("administrador", null)
    await uploadToAll()
    const [common] = [...data.documents.values()]
    asRole("coordinador")
    await upload()
    const [own] = [...data.documents.values()].filter(({ careerId }) => careerId === CAREER)
    expect((await again(common!.id)).status).toBe(403)
    expect((await again(UNKNOWN)).status).toBe(404)
    asRole("docente")
    expect((await again(own!.id)).status).toBe(403)
    asRole("coordinador", OTHER_CAREER)
    expect((await again(own!.id)).status).toBe(404)
    expect(outlined).toHaveLength(2)
  })

  it("says so when the queue does not take it", async () => {
    asRole("coordinador")
    await upload()
    const silent = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    expect(await read(await again(FIRST, { dispatchOutline: async () => Promise.reject(new Error("sin redis")) }))).toEqual({ status: 503, text: '{"message":"No se pudo procesar el documento. Inténtelo de nuevo."}' })
    silent.mockRestore()
  })
})
