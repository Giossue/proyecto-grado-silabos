// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { answerDocuments } from "@silabos/shared/lib/formDocuments"
import { formTemplate, storedForm } from "../configuration/formTemplate"
import { fakeTemplateStore, goldenTemplate, type FakeTemplateWorld } from "../configuration/testing"
import { copySyllabusContent, startDraft, type DraftStartDeps, type DraftStartTx } from "./draftStart"
import type { CopySource, DetailSyllabus, SyllabusDetailStore } from "./syllabusDetail"
import type { EarlierAnswers } from "./syllabusVersionStore"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const EMPTY_FORBIDDEN = '{"message":""}'
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const TARGET = "50000000-0000-4000-8000-000000000001"
const SOURCE = "50000000-0000-4000-8000-000000000002"
const SUBJECT = "a0000000-0000-4000-8000-000000000001"
const CONVOCATION = "b0000000-0000-4000-8000-000000000001"
const FACULTY = "f0000000-0000-4000-8000-000000000001"
const NOW_ISO = new Date(NOW * 1000).toISOString().replace(/\.000Z$/, "+00:00")
const COPY_REJECTED = "Solo puede copiar el contenido de otro paralelo suyo de la misma asignatura a un sílabo editable."

type Row = DetailSyllabus & { answers: Record<string, unknown> }
type ResponseBody = { message?: string; syllabus?: Record<string, unknown>; errors?: Record<string, string[]> }

const question = (clave: string, rest: Record<string, unknown>) => ({ clave, nombre: clave, obligatoria: true, ...rest })
const FORM = {
  secciones: [
    { clave: "datos", titulo: "Datos", preguntas: [question("tema", { tipo: "corta" }), question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Azul"] } })] },
    { clave: "docente", titulo: "Docente", preguntas: [question("perfil", { tipo: "parrafo" }), question("formacion_docente", { tipo: "parrafo" }), question("entrega", { tipo: "fecha" })] },
  ],
}
const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })

let root: string
let world: FakeWorld
let templates: FakeTemplateWorld
let rows: Map<string, Row>
let log: string[]
let earlier: EarlierAnswers | null
let transactionOpen: boolean
let brokenForm: boolean

function globalClient<T extends object>(name: string, target: T): T {
  return Object.fromEntries(
    Object.entries(target).map(([key, value]) => [
      key,
      typeof value !== "function"
        ? value
        : async (...args: unknown[]) => {
            if (transactionOpen) throw new Error(`${name}.${key} asked the global pool for a second connection while the transaction holds one`)
            return (value as (...inner: unknown[]) => unknown)(...args)
          },
    ]),
  ) as T
}

const row = (overrides: Partial<Row> = {}): Row => ({
  id: TARGET,
  state: "sin_iniciar",
  visibleStatus: "sin_iniciar",
  careerId: CAREER,
  convocationState: "en_curso",
  processState: "en_curso",
  dueOn: "2026-12-11",
  currentTeacher: true,
  writtenByUser: true,
  hasLibrarySubmission: false,
  subjectId: SUBJECT,
  convocationId: CONVOCATION,
  subject: "Biología",
  code: "C2",
  parallel: "A",
  career: "Software",
  period: "2026-2",
  startedAt: null,
  savedAt: null,
  version: 0,
  context: { career: { name: "Software", faculty: "Ciencias" }, subject: { name: "Biología", code: "C2" } },
  answers: {},
  ...overrides,
})

const iso = (seconds: number) => new Date(seconds * 1000).toISOString().replace(/\.000Z$/, "+00:00")

const detailStore = (): SyllabusDetailStore => ({
  syllabus: async (id) => {
    const found = rows.get(id.toLowerCase())
    if (!found) return null
    const detail: Partial<Row> = { ...found }
    delete detail.answers
    return detail as DetailSyllabus
  },
  teachers: async () => ["Ana Pérez"],
  values: async (id) => answerDocuments(storedForm(FORM), rows.get(id)?.answers ?? {}),
  revisions: async () => [],
  history: async () => [],
  revisionSnapshot: async () => null,
  signedFacts: async () => ({ coordination: null, verification: null }),
  reviewComments: async () => [],
  signatures: async () => [],
  copySources: async (syllabus) =>
    [...rows.values()]
      .filter((candidate) => candidate.id !== syllabus.id && candidate.subjectId === syllabus.subjectId && candidate.convocationId === syllabus.convocationId)
      .filter((candidate) => candidate.state !== "sin_iniciar" && candidate.currentTeacher)
      .map((candidate): CopySource => ({ id: candidate.id, parallel: candidate.parallel, state: candidate.state })),
  identification: async () => ({ context: rows.get(TARGET)?.context ?? {}, parallelCode: "A", parallelShift: "matutina", teachers: [{ name: "Ana Pérez", email: "ana@ueb.edu.ec" }], formation: null, campus: null, corequisites: null }),
})

function tx(): DraftStartTx {
  const store = fakeTemplateStore(templates)
  return {
    detail: detailStore(),
    templateStore: store,
    logos: {
      async faculty(id) {
        log.push(`logo:${id}`)
        return { id, logo: null }
      },
    },
    async lockSyllabus(id) {
      log.push(`lock:${id}`)
      const found = rows.get(id)
      return found ? { id: found.id, state: found.state, version: found.version, subjectId: found.subjectId, started: found.startedAt !== null } : null
    },
    previousAnswers: async () => earlier,
    version: async () => null,
    async keepVersion(syllabusId, reason) {
      log.push(`keep:${reason}:${JSON.stringify(rows.get(syllabusId)?.answers)}`)
    },
    templateForm: async () => (templates.template === null ? null : brokenForm ? { secciones: "no" } : FORM),
    storedAnswers: async (syllabusId) => structuredClone(rows.get(syllabusId)?.answers ?? {}),
    async saveAnswers(syllabusId, answers) {
      log.push("save")
      rows.get(syllabusId)!.answers = answers
    },
    async start(syllabusId, now) {
      log.push("start")
      Object.assign(rows.get(syllabusId)!, { startedAt: iso(now), savedAt: iso(now), version: 1 })
    },
    async copied(syllabusId, version, now, state) {
      log.push("copied")
      const found = rows.get(syllabusId)!
      Object.assign(found, { state, startedAt: found.startedAt ?? iso(now), savedAt: iso(now), version })
    },
  }
}

function clone(source: Map<string, Row>): Map<string, Row> {
  return new Map([...source].map(([id, item]) => [id, { ...item, answers: { ...item.answers } }]))
}

const deps = (): DraftStartDeps => ({
  bridge: fakeDeps(world),
  store: globalClient("store", detailStore()),
  today: () => "2026-11-23",
  now: () => NOW,
  async transaction(work) {
    const saved = clone(rows)
    log.push("begin")
    transactionOpen = true
    try {
      const result = await work(tx())
      log.push("commit")
      return result
    } catch (error) {
      rows = saved
      log.push("rollback")
      throw error
    } finally {
      transactionOpen = false
    }
  },
})

async function call(response: Promise<Response>) {
  const result = await response
  const text = await result.text()
  return { status: result.status, text, json: text.startsWith("{") ? (JSON.parse(text) as ResponseBody) : null }
}

const start = (id = TARGET) => call(startDraft(apiRequest(`/api/v1/teacher/syllabi/${id}/start`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken } }), id, deps()))

function copy(body: unknown, target = TARGET, source = SOURCE, headers: Record<string, string> = { "content-type": "application/json" }) {
  const base = apiRequest(`/api/v1/teacher/syllabi/${target}/copy-from/${source}`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken, ...headers } })
  return call(copySyllabusContent(new Request(base, { body: typeof body === "string" ? body : JSON.stringify(body) }), target, source, deps()))
}

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "silabos-start-"))
  process.env.STORAGE_PATH = path.join(root, "storage", "app")
  process.env.PUBLIC_ASSETS_PATH = path.join(root, "public")
})

afterAll(async () => {
  delete process.env.STORAGE_PATH
  delete process.env.PUBLIC_ASSETS_PATH
  await rm(root, { recursive: true, force: true })
})

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ careerId: CAREER })],
  }
  templates = { template: formTemplate(goldenTemplate(), storedForm(FORM)) }
  rows = new Map([[TARGET, row()]])
  log = []
  earlier = null
  transactionOpen = false
  brokenForm = false
})

describe("POST teacher/syllabi/{syllabus}/start", () => {
  it("starts the draft from the form, without answers when the teacher has no previous syllabus of the subject, and returns it", async () => {
    const response = await start()

    expect(response.status).toBe(200)
    expect(Object.keys(response.json!)).toEqual(["message", "syllabus"])
    expect(response.json!.message).toBe("Sílabo preparado.")
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "sin_iniciar", iniciado_en: NOW_ISO, version_bloqueo: 1, guardado_en: NOW_ISO })
    expect(log).toEqual(["begin", `lock:${TARGET}`, "save", "start", "commit"])
    expect(rows.get(TARGET)!.answers).toEqual({})
  })

  it("returns each question by its key, with its blank document and what it already answers", async () => {
    rows.get(TARGET)!.answers = { perfil: text("Ingeniera") }
    const { sections } = (await start()).json!.syllabus as { sections: { id: string; fields: Record<string, unknown>[] }[] }

    expect(sections.map((section) => [section.id, section.fields.map((field) => field.id)])).toEqual([["datos", ["tema", "color"]], ["docente", ["perfil", "formacion_docente", "entrega"]]])
    expect(sections[0].fields[0]).toMatchObject({ id: "tema", key: "tema", label: "tema", quien_llena: "docente", required: true, teacher_editable: true, value: null })
    expect(JSON.stringify(sections[1].fields[0].value)).toContain("Ingeniera")
  })

  it("inherits the answers of the previous period the form still accepts, over the ones it had", async () => {
    earlier = { answers: { tema: "Redes", color: "Verde", perfil: text("De antes"), retirada: "Algo" }, form: FORM, sameProcess: false }
    rows.get(TARGET)!.answers = { perfil: text("Arrastrado"), color: "Azul" }
    const response = await start()

    expect(response.status).toBe(200)
    expect(rows.get(TARGET)!.answers).toEqual({ tema: "Redes", color: "Azul", perfil: text("De antes") })
    expect(rows.get(TARGET)!.state).toBe("sin_iniciar")
  })

  it("takes the earlier answers to today's form: a question created again and an option whose text was corrected", async () => {
    const before = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [{ ...question("asunto", { tipo: "corta" }), nombre: "tema" }, question("color", { tipo: "desplegable", ajustes: { opciones: ["Rojo", "Azull"] } })] }] }
    earlier = { answers: { asunto: "Redes", color: "Azull" }, form: before, sameProcess: false }
    expect((await start()).status).toBe(200)
    expect(rows.get(TARGET)!.answers).toEqual({ tema: "Redes", color: "Azul" })
  })

  it("never inherits the teacher's formation nor a date from the previous period: the teacher writes them in each syllabus", async () => {
    earlier = { answers: { tema: "Redes", formacion_docente: text("Magíster en Redes"), entrega: "2026-05-04" }, form: FORM, sameProcess: false }
    expect((await start()).status).toBe(200)
    expect(rows.get(TARGET)!.answers).toEqual({ tema: "Redes" })
  })

  it("brings back everything the teacher wrote in this same period when the parallel returns to them", async () => {
    const written = { tema: "Redes", formacion_docente: text("Magíster en Redes"), entrega: "2026-12-04" }
    earlier = { answers: written, form: FORM, sameProcess: true }
    expect((await start()).status).toBe(200)
    expect(rows.get(TARGET)!.answers).toEqual(written)
  })

  it("opening an already prepared syllabus again returns it as it is, without copying anything or changing its state", async () => {
    rows.set(TARGET, row({ startedAt: iso(NOW - 60), savedAt: iso(NOW - 60), version: 1, answers: { tema: "Propio" } }))
    earlier = { answers: { tema: "De antes" }, form: FORM, sameProcess: false }
    const response = await start()
    expect(response.status).toBe(200)
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "sin_iniciar", iniciado_en: iso(NOW - 60), version_bloqueo: 1 })
    expect(log).toEqual(["begin", `lock:${TARGET}`, "commit"])
    expect(rows.get(TARGET)!.answers).toEqual({ tema: "Propio" })
  })

  it("reads the faculty logo through its own transaction, so many teachers starting at once cannot use up the connection pool", async () => {
    const withFaculty = { career: { name: "Software", faculty: "Ciencias", faculty_id: FACULTY }, subject: { name: "Biología", code: "C2" } }
    rows.set(TARGET, row({ context: withFaculty }))
    const response = await start()
    expect(response.status).toBe(200)
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, iniciado_en: NOW_ISO, version_bloqueo: 1, presentation: { logos: { faculty: expect.stringContaining("/images/silabo/facultad.jpeg?v=") } } })
    expect(log).toEqual(["begin", `lock:${TARGET}`, "save", "start", `logo:${FACULTY}`, "commit"])

    log = []
    const again = await start()
    expect(again.status).toBe(200)
    expect(log).toEqual(["begin", `lock:${TARGET}`, `logo:${FACULTY}`, "commit"])
  })

  it("refuses a draft that another session already started", async () => {
    const facts = row()
    rows.set(TARGET, { ...facts, state: "borrador" })
    const store = detailStore()
    const response = await call(
      startDraft(apiRequest(`/api/v1/teacher/syllabi/${TARGET}/start`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken } }), TARGET, {
        ...deps(),
        store: { ...store, syllabus: async () => facts },
      }),
    )
    expect(response).toMatchObject({ status: 422, json: { message: "El borrador ya se inició o no se puede editar.", errors: { syllabus: ["El borrador ya se inició o no se puede editar."] } } })
  })

  it("only lets the current teacher start an unstarted draft of a running convocation before its deadline", async () => {
    rows.set(TARGET, row({ state: "borrador" }))
    expect(await start()).toMatchObject({ status: 403, text: EMPTY_FORBIDDEN })
    rows.set(TARGET, row({ processState: "pausado" }))
    expect(await start()).toMatchObject({ status: 403, text: EMPTY_FORBIDDEN })
    rows.set(TARGET, row({ dueOn: "2026-11-22" }))
    expect(await start()).toMatchObject({ status: 403, text: EMPTY_FORBIDDEN })
    rows.set(TARGET, row({ currentTeacher: false }))
    expect(await start()).toMatchObject({ status: 403, text: EMPTY_FORBIDDEN })
    rows.set(TARGET, row())
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    expect(await start()).toMatchObject({ status: 403, text: EMPTY_FORBIDDEN })
    expect(log).toEqual([])
  })

  it("leaves unknown syllabi and malformed ids to Laravel", async () => {
    expect(await start("50000000-0000-4000-8000-0000000000ff")).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect(await start("abc")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})

describe("POST teacher/syllabi/{syllabus}/copy-from/{source}", () => {
  beforeEach(() => {
    rows.set(SOURCE, row({ id: SOURCE, parallel: "B", state: "borrador", version: 4, startedAt: "2026-11-20T14:00:00+00:00", answers: { tema: "Redes", color: "Verde", formacion_docente: text("Magíster"), entrega: "2026-12-11" } }))
    rows.set(TARGET, row({ state: "borrador", version: 2, startedAt: "2026-11-21T10:00:00+00:00", answers: { perfil: text("Propio") } }))
  })

  it("copies the answers of another own parallel the form accepts and replaces the previous ones", async () => {
    const response = await copy({ version_bloqueo: 2 })

    expect(response.status).toBe(200)
    expect(response.json!.message).toBe("Contenido copiado desde el paralelo B.")
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "borrador", version_bloqueo: 3, iniciado_en: "2026-11-21T10:00:00+00:00", guardado_en: NOW_ISO })
    expect(rows.get(TARGET)!.answers).toEqual({ tema: "Redes", formacion_docente: text("Magíster"), entrega: "2026-12-11" })
    expect(log).toEqual(["begin", `lock:${TARGET}`, `keep:copia_paralelo:${JSON.stringify({ perfil: text("Propio") })}`, "save", "copied", "commit"])
  })

  it("reads the faculty logo of the copied syllabus through its own transaction", async () => {
    rows.get(TARGET)!.context = { career: { name: "Software", faculty: "Ciencias", faculty_id: FACULTY }, subject: { name: "Biología", code: "C2" } }
    const response = await copy({ version_bloqueo: 2 })
    expect(response.status).toBe(200)
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "borrador", version_bloqueo: 3, presentation: { logos: { faculty: expect.stringContaining("/images/silabo/facultad.jpeg?v=") } } })
    expect(log).toEqual(["begin", `lock:${TARGET}`, expect.stringMatching(/^keep:copia_paralelo:/), "save", "copied", `logo:${FACULTY}`, "commit"])
  })

  it("starts an unstarted target while copying", async () => {
    rows.set(TARGET, row({ version: 0 }))
    const response = await copy({ version_bloqueo: 0 })
    expect(response.json!.syllabus).toMatchObject({ state: "borrador", version_bloqueo: 1, iniciado_en: NOW_ISO })
  })

  it("answers a recoverable conflict for a stale version without writing", async () => {
    const response = await copy({ version_bloqueo: 1 })
    expect(response).toMatchObject({ status: 409, json: { message: "El borrador cambió en otra sesión. Recargue antes de continuar.", code: "conflicto_version_borrador", version_bloqueo_actual: 2 } })
    expect(rows.get(TARGET)!.version).toBe(2)
  })

  it("copies into a syllabus with a correction requested and keeps it there", async () => {
    rows.get(TARGET)!.state = "correccion_solicitada"
    const response = await copy({ version_bloqueo: 2 })
    expect(response.status).toBe(200)
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "correccion_solicitada", version_bloqueo: 3 })
    expect(rows.get(TARGET)!.answers).toEqual({ tema: "Redes", formacion_docente: text("Magíster"), entrega: "2026-12-11" })
  })

  it("stops without touching the answers when the saved form does not pass validation", async () => {
    brokenForm = true
    const response = await copy({ version_bloqueo: 2 })
    expect(response.status).toBe(500)
    expect(rows.get(TARGET)!).toMatchObject({ state: "borrador", version: 2, answers: { perfil: text("Propio") } })
    expect(log).not.toContain("save")
  })

  it("rejects copying from a parallel that was not started", async () => {
    rows.get(SOURCE)!.state = "sin_iniciar"
    expect(await copy({ version_bloqueo: 2 })).toMatchObject({ status: 422, json: { errors: { syllabus: [COPY_REJECTED] } } })
    expect(log).toEqual(["begin", `lock:${TARGET}`, "rollback"])
  })

  it("forbids copying into a sent syllabus or from one the teacher cannot see", async () => {
    rows.get(TARGET)!.state = "en_revision"
    expect(await copy({ version_bloqueo: 2 })).toMatchObject({ status: 403, text: FORBIDDEN })
    rows.get(TARGET)!.state = "borrador"
    Object.assign(rows.get(SOURCE)!, { currentTeacher: false, writtenByUser: false })
    expect(await copy({ version_bloqueo: 2 })).toMatchObject({ status: 403, text: FORBIDDEN })
    expect(log).toEqual([])
  })

  it("validates the edit version like Laravel", async () => {
    expect((await copy({})).json).toEqual({ message: "El campo versión de edición es obligatorio.", errors: { version_bloqueo: ["El campo versión de edición es obligatorio."] } })
    expect((await copy({ version_bloqueo: "dos" })).json?.errors).toEqual({ version_bloqueo: ["El campo versión de edición debe ser un número entero."] })
    expect((await copy({ version_bloqueo: -1 })).json?.errors).toEqual({ version_bloqueo: ["El campo versión de edición debe ser al menos 0."] })
    expect(log).toEqual([])
  })

  it("reads form bodies like JSON, answers Laravel's 404 for unknown syllabi and copies with the official definition when none is stored", async () => {
    expect((await copy("version_bloqueo=2", TARGET, SOURCE, { "content-type": "application/x-www-form-urlencoded" })).status).toBe(200)
    expect(await copy({ version_bloqueo: 2 }, TARGET, "50000000-0000-4000-8000-0000000000ff")).toMatchObject({ status: 404, text: MISSING_RECORD })
    templates.template = null
    expect(await copy({ version_bloqueo: 3 })).toMatchObject({ status: 404 })
  })
})

