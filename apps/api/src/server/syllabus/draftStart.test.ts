// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { fakeTemplateStore, fieldId, FORMATION_FIELD_ID, goldenFields, goldenTemplate, type FakeTemplateWorld, withFormation } from "../configuration/testing"
import { fieldResponseNormalize } from "../configuration/templateRehearsal"
import { teacherTemplateOf } from "../configuration/subjectProfileFields"
import { definitionHash } from "../ficha/definitionHash"
import type { TemplateDefinition } from "../configuration/templateRuntime"
import { copySyllabusContent, startDraft, type DraftStartDeps, type DraftStartTx } from "./draftStart"
import type { CopySource, DetailSyllabus, SyllabusDetailStore } from "./syllabusDetail"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const EMPTY_FORBIDDEN = '{"message":""}'
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const TARGET = "50000000-0000-4000-8000-000000000001"
const SOURCE = "50000000-0000-4000-8000-000000000002"
const PREVIOUS = "50000000-0000-4000-8000-000000000009"
const SUBJECT = "a0000000-0000-4000-8000-000000000001"
const CONVOCATION = "b0000000-0000-4000-8000-000000000001"
const FACULTY = "f0000000-0000-4000-8000-000000000001"
const NOW_ISO = new Date(NOW * 1000).toISOString().replace(/\.000Z$/, "+00:00")
const COPY_REJECTED = "Solo puede copiar desde otro paralelo suyo de la misma asignatura, y solo hacia un sílabo que aún no ha enviado."

type Row = DetailSyllabus & { values: Map<string, unknown>; fingerprints?: Map<string, string | null>; keys?: Map<string, string>; definitions?: Map<string, unknown> }
type ResponseBody = { message?: string; syllabus?: Record<string, unknown>; errors?: Record<string, string[]> }

let root: string
let world: FakeWorld
let templates: FakeTemplateWorld
let rows: Map<string, Row>
let log: string[]
let previousSource: { id: string; templateUnchanged: boolean } | null
let modifiedAtSeen: (string | null)[]
let fingerprints: Map<string, string>
let transactionOpen: boolean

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
  careerId: CAREER,
  convocationState: "abierto",
  processState: "abierto",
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
  values: new Map(),
  ...overrides,
})

const iso = (seconds: number) => new Date(seconds * 1000).toISOString().replace(/\.000Z$/, "+00:00")

const detailStore = (): SyllabusDetailStore => ({
  syllabus: async (id) => {
    const found = rows.get(id.toLowerCase())
    if (!found) return null
    const detail: Partial<Row> = { ...found }
    delete detail.values
    delete detail.fingerprints
    delete detail.keys
    delete detail.definitions
    return detail as DetailSyllabus
  },
  teachers: async () => ["Ana Pérez"],
  values: async (id) => new Map(rows.get(id)?.values ?? []),
  hasArchivedValues: async () => false,
  archivedFields: async () => null,
  revisions: async () => [],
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
  fieldContents: async () => new Map(),
})

const liveFields = () => (templates.template ?? goldenTemplate()).sections.flatMap((section) => section.blocks.flatMap((block) => block.fields))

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
    async previousPeriodSource(_id, _subject, _user, modifiedAt) {
      modifiedAtSeen.push(modifiedAt)
      return previousSource
    },
    async teacherFields() {
      return liveFields().filter((field) => field.responsible !== "institucional").map((field) => ({ id: field.id, key: field.key, responsible: field.responsible, content: field.content }))
    },
    async previousValues(syllabusId) {
      const found = rows.get(syllabusId)
      const live = new Map(liveFields().map((field) => [field.id, field]))
      return [...(found?.values ?? [])].map(([id, value]) => ({
        fieldId: id,
        key: found?.keys?.get(id) ?? live.get(id)?.key ?? "",
        live: live.has(id),
        value,
        fingerprint: found?.fingerprints?.get(id) ?? null,
        definition: found?.definitions?.has(id) ? found.definitions.get(id) : (live.get(id)?.content ?? null),
      }))
    },
    async values(syllabusId, fieldIds) {
      return [...(rows.get(syllabusId)?.values ?? [])].filter(([id]) => fieldIds.includes(id)).map(([id, value]) => ({ fieldId: id, value }))
    },
    async deleteValues(syllabusId, fieldIds) {
      log.push("delete")
      for (const id of fieldIds) rows.get(syllabusId)?.values.delete(id)
    },
    async insertValue(syllabusId, id, document, fingerprint) {
      log.push(`insert:${id}`)
      fingerprints.set(id, fingerprint)
      rows.get(syllabusId)?.values.set(id, document)
    },
    async carryTeacherFields(syllabusId, template) {
      log.push(`carry:${syllabusId}:${template.id}`)
    },
    async start(syllabusId, now) {
      log.push("start")
      Object.assign(rows.get(syllabusId)!, { startedAt: iso(now), savedAt: iso(now), version: 1 })
    },
    async copied(syllabusId, version, now) {
      log.push("copied")
      const found = rows.get(syllabusId)!
      Object.assign(found, { state: "borrador", startedAt: found.startedAt ?? iso(now), savedAt: iso(now), version })
    },
  }
}

function clone(source: Map<string, Row>): Map<string, Row> {
  return new Map([...source].map(([id, item]) => [id, { ...item, values: new Map(item.values) }]))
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

const definition = () => goldenTemplate().definition as TemplateDefinition
const fieldIndex = (key: string) => goldenFields.findIndex((field) => field.key === key)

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
  templates = { template: goldenTemplate(), values: [] }
  rows = new Map([[TARGET, row()]])
  log = []
  previousSource = null
  modifiedAtSeen = []
  fingerprints = new Map()
  transactionOpen = false
})

describe("POST teacher/syllabi/{syllabus}/start", () => {
  it("starts the draft from the template, carries the teacher fields and returns the syllabus", async () => {
    templates.template = { ...goldenTemplate(), modifiedAt: "2026-11-23 16:10:54.932237+00" }
    const response = await start()

    expect(response.status).toBe(200)
    expect(Object.keys(response.json!)).toEqual(["message", "syllabus"])
    expect(response.json!.message).toBe("Sílabo preparado con la plantilla y los datos maestros fijados.")
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "sin_iniciar", iniciado_en: NOW_ISO, version_bloqueo: 1, guardado_en: NOW_ISO })
    expect(log).toEqual(["begin", `lock:${TARGET}`, `carry:${TARGET}:${goldenTemplate().id}`, "start", "commit"])
    expect(modifiedAtSeen).toEqual(["2026-11-23 16:10:54.932237+00"])
  })

  it("inherits the teacher answers of the previous period, like StartDraft::inherit", async () => {
    previousSource = { id: PREVIOUS, templateUnchanged: true }
    const techniques = fieldId(fieldIndex("tecnicas_ensenanza"))
    const answer = goldenFields[fieldIndex("tecnicas_ensenanza")].stored
    rows.set(PREVIOUS, row({ id: PREVIOUS, state: "aprobado", values: new Map<string, unknown>([[techniques, answer]]), fingerprints: new Map([[techniques, "huella-de-antes-de-una-migracion"]]) }))
    const inherited = [techniques]
    const response = await start()
    expect(response.status).toBe(200)
    expect(log).toEqual(["begin", `lock:${TARGET}`, "delete", ...inherited.map((id) => `insert:${id}`), `carry:${TARGET}:${goldenTemplate().id}`, "start", "commit"])
    expect(fingerprints.get(techniques)).toBe(definitionHash(goldenFields[fieldIndex("tecnicas_ensenanza")].content))
    expect(rows.get(TARGET)!.state).toBe("sin_iniciar")
    expect([...rows.get(TARGET)!.values.keys()]).toEqual(inherited)
    const content = goldenFields[fieldIndex("tecnicas_ensenanza")].content
    expect(rows.get(TARGET)!.values.get(techniques)).toEqual(fieldResponseNormalize(teacherTemplateOf(content, null, definition()), answer, definition(), "value", content))
  })

  it("never inherits the teacher's formation from the previous period: the teacher writes it in each syllabus", async () => {
    templates.template = withFormation()
    previousSource = { id: PREVIOUS, templateUnchanged: true }
    const techniques = fieldId(fieldIndex("tecnicas_ensenanza"))
    const answer = goldenFields[fieldIndex("tecnicas_ensenanza")].stored
    const formation = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Magíster en Redes" }] }] }
    rows.set(PREVIOUS, row({ id: PREVIOUS, state: "aprobado", values: new Map<string, unknown>([[techniques, answer], [FORMATION_FIELD_ID, formation]]) }))
    const response = await start()
    expect(response.status).toBe(200)
    expect([...rows.get(TARGET)!.values.keys()]).toEqual([techniques])
  })

  describe("after the template changed since the previous period", () => {
    const CHANGED_AT = "2026-12-01 10:00:00+00"
    const idOf = (key: string) => fieldId(fieldIndex(key))
    const contentOf = (key: string) => goldenFields[fieldIndex(key)].content
    const storedOf = (key: string) => goldenFields[fieldIndex(key)].stored
    const shelf = (...books: Record<string, string>[]) => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind: "bibliografia", props: [], value: { libros: books } } }] })
    const inheritedShelf = (...books: Record<string, string>[]) => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind: "bibliografia", props: {}, value: { libros: books } } }] })
    const BOOK = { autor: "Pressman", titulo: "Ingeniería del software", anio: "2010", ciudad: "México", editorial: "McGraw-Hill", isbn: "978-607", codigo: "B-12" }
    type BookSchema = { label: string; value: { libros: { items: { properties: Record<string, Record<string, unknown>> } } } }

    const changedTemplate = (change: (books: BookSchema) => void = () => {}) => {
      const template = goldenTemplate()
      const blocks = structuredClone(template.definition.blocks) as Record<string, unknown>
      change(blocks.bibliografia as BookSchema)
      return { ...template, modifiedAt: CHANGED_AT, definition: { ...template.definition, blocks } as TemplateDefinition }
    }

    const previous = (values: [string, unknown, string | null][], keys: [string, string][] = [], definitions: [string, unknown][] = []) => {
      const saved = row({ id: PREVIOUS, state: "aprobado", values: new Map(values.map(([id, value]) => [id, value])), fingerprints: new Map(values.map(([id, , fingerprint]) => [id, fingerprint])), keys: new Map(keys), definitions: new Map(definitions) })
      rows.set(PREVIOUS, saved)
      return JSON.stringify([...saved.values])
    }

    beforeEach(() => {
      previousSource = { id: PREVIOUS, templateUnchanged: false }
      templates.template = changedTemplate()
    })

    it("inherits every field whose definition did not change and leaves the changed one with the new template", async () => {
      const oldDescription = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Descripción de antes" }] }] }
      const before = previous(
        [
          [idOf("tecnicas_ensenanza"), storedOf("tecnicas_ensenanza"), definitionHash(contentOf("tecnicas_ensenanza"))],
          [idOf("descripcion"), storedOf("descripcion"), definitionHash(oldDescription)],
        ],
        [],
        [[idOf("descripcion"), oldDescription]],
      )
      const response = await start()
      expect(response.status).toBe(200)
      expect(response.json!.syllabus).toMatchObject({ state: "sin_iniciar" })
      expect(modifiedAtSeen).toEqual([CHANGED_AT])
      expect([...rows.get(TARGET)!.values.keys()]).toEqual([idOf("tecnicas_ensenanza")])
      expect(fingerprints.get(idOf("tecnicas_ensenanza"))).toBe(definitionHash(contentOf("tecnicas_ensenanza")))
      expect(log).toEqual(["begin", `lock:${TARGET}`, "delete", `insert:${idOf("tecnicas_ensenanza")}`, `carry:${TARGET}:${goldenTemplate().id}`, "start", "commit"])
      expect(JSON.stringify([...rows.get(PREVIOUS)!.values])).toBe(before)
    })

    it("finds the previous value by the field key when saving the template gave the field a new id", async () => {
      const retired = "01a1c5ba-0000-7000-8000-00000000ffff"
      previous([[retired, storedOf("tecnicas_ensenanza"), definitionHash(contentOf("tecnicas_ensenanza"))]], [[retired, "tecnicas_ensenanza"]])
      const response = await start()
      expect(response.status).toBe(200)
      expect([...rows.get(TARGET)!.values.keys()]).toEqual([idOf("tecnicas_ensenanza")])
      expect(rows.get(TARGET)!.values.get(idOf("tecnicas_ensenanza"))).toEqual(fieldResponseNormalize(teacherTemplateOf(contentOf("tecnicas_ensenanza"), null, definition()), storedOf("tecnicas_ensenanza"), definition(), "value", contentOf("tecnicas_ensenanza")))
    })

    it("ignores the starting rows of a table when comparing its definition, because the teacher's own rows replace them", async () => {
      const retired = "01a1c5ba-0000-7000-8000-00000000fffe"
      const startedWith = shelf({ autor: "", titulo: "", anio: "", ciudad: "", editorial: "", isbn: "" })
      previous([[retired, shelf(BOOK), definitionHash(startedWith)]], [[retired, "bibliografia"]], [[retired, startedWith]])
      expect((await start()).status).toBe(200)
      expect(rows.get(TARGET)!.values.get(idOf("bibliografia"))).toEqual(inheritedShelf(BOOK))
    })

    it("does not inherit when the definition the value was written with is no longer known and the fingerprint differs", async () => {
      const startedWith = shelf({ autor: "", titulo: "", anio: "", ciudad: "", editorial: "", isbn: "" })
      previous([[idOf("bibliografia"), shelf(BOOK), definitionHash(startedWith)]])
      expect((await start()).status).toBe(200)
      expect(rows.get(TARGET)!.values.has(idOf("bibliografia"))).toBe(false)
    })

    it("inherits a table whose design or texts changed but keeps the same data", async () => {
      templates.template = changedTemplate((books) => {
        books.label = "Libros de la asignatura"
        books.value.libros.items.properties.autor.title = "Autor o autores"
      })
      previous([[idOf("bibliografia"), shelf(BOOK), definitionHash(contentOf("bibliografia"))]])
      expect((await start()).status).toBe(200)
      expect(rows.get(TARGET)!.values.get(idOf("bibliografia"))).toEqual(inheritedShelf(BOOK))
    })

    it("inherits a table that gained a column, with the new column empty", async () => {
      templates.template = changedTemplate((books) => {
        books.value.libros.items.properties.url = { type: "string", title: "Enlace", maxLength: 1000, multiline: false }
      })
      previous([[idOf("bibliografia"), shelf(BOOK), definitionHash(contentOf("bibliografia"))]])
      expect((await start()).status).toBe(200)
      expect(rows.get(TARGET)!.values.get(idOf("bibliografia"))).toEqual(inheritedShelf({ ...BOOK, url: "" }))
    })

    it("does not inherit a table that would lose what the teacher wrote, because a column was removed or its data no longer fits", async () => {
      templates.template = changedTemplate((books) => {
        delete books.value.libros.items.properties.codigo
      })
      const before = previous([[idOf("bibliografia"), shelf(BOOK), definitionHash(contentOf("bibliografia"))]])
      expect((await start()).status).toBe(200)
      expect(rows.get(TARGET)!.values.has(idOf("bibliografia"))).toBe(false)
      expect(JSON.stringify([...rows.get(PREVIOUS)!.values])).toBe(before)

      rows.set(TARGET, row())
      templates.template = changedTemplate((books) => {
        books.value.libros.items.properties.anio = { type: "string", title: "Año", oneOf: [{ const: "reciente", title: "Reciente" }] }
      })
      expect((await start()).status).toBe(200)
      expect(rows.get(TARGET)!.values.has(idOf("bibliografia"))).toBe(false)
    })
  })

  it("opening an already prepared syllabus again returns it as it is, without copying anything or changing its state", async () => {
    rows.set(TARGET, row({ startedAt: iso(NOW - 60), savedAt: iso(NOW - 60), version: 1, values: new Map<string, unknown>([["campo", { type: "doc" }]]) }))
    previousSource = { id: PREVIOUS, templateUnchanged: true }
    const response = await start()
    expect(response.status).toBe(200)
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "sin_iniciar", iniciado_en: iso(NOW - 60), version_bloqueo: 1 })
    expect(log).toEqual(["begin", `lock:${TARGET}`, "commit"])
    expect([...rows.get(TARGET)!.values.keys()]).toEqual(["campo"])
  })

  it("reads the faculty logo through its own transaction, so many teachers starting at once cannot use up the connection pool", async () => {
    const withFaculty = { career: { name: "Software", faculty: "Ciencias", faculty_id: FACULTY }, subject: { name: "Biología", code: "C2" } }
    rows.set(TARGET, row({ context: withFaculty }))
    const response = await start()
    expect(response.status).toBe(200)
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, iniciado_en: NOW_ISO, version_bloqueo: 1, presentation: { logos: { faculty: expect.stringContaining("/images/silabo/facultad.jpeg?v=") } } })
    expect(log).toEqual(["begin", `lock:${TARGET}`, `carry:${TARGET}:${goldenTemplate().id}`, "start", `logo:${FACULTY}`, "commit"])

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
    expect(response).toMatchObject({ status: 422, json: { message: "El borrador ya fue iniciado o no está editable.", errors: { syllabus: ["El borrador ya fue iniciado o no está editable."] } } })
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
  const techniques = fieldId(fieldIndex("tecnicas_ensenanza"))
  const bibliography = fieldId(fieldIndex("bibliografia"))
  const evaluation = fieldId(fieldIndex("indicadores_evaluacion"))

  beforeEach(() => {
    rows.set(SOURCE, row({ id: SOURCE, parallel: "B", state: "borrador", version: 4, startedAt: "2026-11-20T14:00:00+00:00", values: new Map<string, unknown>([
      [techniques, goldenFields[fieldIndex("tecnicas_ensenanza")].stored],
      [evaluation, { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Institucional" }] }] }],
    ]) }))
    rows.set(TARGET, row({ state: "borrador", version: 2, startedAt: "2026-11-21T10:00:00+00:00", values: new Map<string, unknown>([[bibliography, { type: "doc", content: [{ type: "paragraph" }] }]]) }))
  })

  it("copies the teacher fields of another own parallel and replaces the previous answers", async () => {
    const response = await copy({ version_bloqueo: 2 })

    expect(response.status).toBe(200)
    expect(response.json!.message).toBe("Contenido copiado desde el paralelo B.")
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "borrador", version_bloqueo: 3, iniciado_en: "2026-11-21T10:00:00+00:00", guardado_en: NOW_ISO })
    const copied = rows.get(TARGET)!.values
    expect([...copied.keys()]).toEqual([techniques])
    const content = goldenFields[fieldIndex("tecnicas_ensenanza")].content
    expect(copied.get(techniques)).toEqual(fieldResponseNormalize(teacherTemplateOf(content, null, definition()), goldenFields[fieldIndex("tecnicas_ensenanza")].stored, definition(), "value", content))
    expect(log).toEqual(["begin", `lock:${TARGET}`, "delete", `insert:${techniques}`, "copied", "commit"])
  })

  it("reads the faculty logo of the copied syllabus through its own transaction", async () => {
    rows.get(TARGET)!.context = { career: { name: "Software", faculty: "Ciencias", faculty_id: FACULTY }, subject: { name: "Biología", code: "C2" } }
    const response = await copy({ version_bloqueo: 2 })
    expect(response.status).toBe(200)
    expect(response.json!.syllabus).toMatchObject({ id: TARGET, state: "borrador", version_bloqueo: 3, presentation: { logos: { faculty: expect.stringContaining("/images/silabo/facultad.jpeg?v=") } } })
    expect(log).toEqual(["begin", `lock:${TARGET}`, "delete", `insert:${techniques}`, "copied", `logo:${FACULTY}`, "commit"])
  })

  it("starts an unstarted target while copying", async () => {
    rows.set(TARGET, row({ version: 0 }))
    const response = await copy({ version_bloqueo: 0 })
    expect(response.json!.syllabus).toMatchObject({ state: "borrador", version_bloqueo: 1, iniciado_en: NOW_ISO })
  })

  it("answers a recoverable conflict for a stale version without writing", async () => {
    const response = await copy({ version_bloqueo: 1 })
    expect(response).toMatchObject({ status: 409, json: { message: "El borrador cambió en otra sesión. Recarga antes de continuar.", code: "conflicto_version_borrador", version_bloqueo_actual: 2 } })
    expect(rows.get(TARGET)!.version).toBe(2)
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

  it("copia y hereda las filas de un campo que llena solo el docente aunque la plantilla empiece con otras", async () => {
    const line = (text: string) => (text === "" ? { type: "paragraph", attrs: { textAlign: "left" } } : { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text }] })
    const grid = (...cells: string[]) => ({ type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [line("Resultado")] }] }, ...cells.map((text) => ({ type: "tableRow", content: [{ type: "tableCell", content: [line(text)] }] }))] }] })
    const target = templates.template!.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields)).find((field) => field.id === fieldId(fieldIndex("tecnicas_ensenanza")))!
    target.content = grid("", "", "", "")
    templates.template!.definition = { ...templates.template!.definition, teacher_fields: [target.key] }
    const own = { ...grid("Analiza", "Evalúa"), attrs: { ownText: true } }
    const written = () => JSON.stringify(rows.get(TARGET)!.values.get(target.id))
    const store = tx().teacherFields
    const withTarget = async (): Promise<Awaited<ReturnType<DraftStartTx["teacherFields"]>>> => (await store("")).map((field) => (field.id === target.id ? { ...field, content: target.content } : field))
    const previous = { ...deps(), transaction: <T,>(work: (inner: DraftStartTx) => Promise<T>) => work({ ...tx(), teacherFields: withTarget }) }

    rows.set(SOURCE, row({ id: SOURCE, state: "borrador", parallel: "B", values: new Map<string, unknown>([[target.id, own]]) }))
    const base = apiRequest(`/api/v1/teacher/syllabi/${TARGET}/copy-from/${SOURCE}`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken, "content-type": "application/json" } })
    const copied = await call(copySyllabusContent(new Request(base, { body: JSON.stringify({ version_bloqueo: 2 }) }), TARGET, SOURCE, previous))
    expect(copied.status).toBe(200)
    expect(written()).toContain("Evalúa")

    rows.set(TARGET, row())
    rows.set(PREVIOUS, row({ id: PREVIOUS, state: "aprobado", values: new Map<string, unknown>([[target.id, own]]) }))
    previousSource = { id: PREVIOUS, templateUnchanged: true }
    const started = await call(startDraft(apiRequest(`/api/v1/teacher/syllabi/${TARGET}/start`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken } }), TARGET, previous))
    expect(started.status).toBe(200)
    expect(written()).toContain("Analiza")
    expect(written()).toContain("Evalúa")
  })

  it("rolls back when a copied answer no longer fits its field", async () => {
    rows.get(SOURCE)!.values.set(techniques, { type: "doc", content: [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Otro texto" }] }] })
    const response = await copy({ version_bloqueo: 2 })
    expect(response.status).toBe(422)
    expect(response.json!.errors).toEqual({ value: ["El diseño contiene un elemento no permitido."] })
    expect(rows.get(TARGET)!.values.has(bibliography)).toBe(true)
  })

  it("reads form bodies like JSON, answers Laravel's 404 for unknown syllabi and copies with the official definition when none is stored", async () => {
    expect((await copy("version_bloqueo=2", TARGET, SOURCE, { "content-type": "application/x-www-form-urlencoded" })).status).toBe(200)
    expect(await copy({ version_bloqueo: 2 }, TARGET, "50000000-0000-4000-8000-0000000000ff")).toMatchObject({ status: 404, text: MISSING_RECORD })
    templates.template = null
    expect(await copy({ version_bloqueo: 3 })).toMatchObject({ status: 404 })
  })
})

