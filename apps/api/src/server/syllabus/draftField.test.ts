// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { fakeTemplateStore, fieldId, goldenTemplate, TEMPLATE_ID, type FakeTemplateWorld } from "../configuration/testing"
import type { PhpRecord } from "../configuration/phpValues"
import { syllabusSectionPayload } from "../configuration/templatePresentation"
import { definitionHash } from "../ficha/definitionHash"
import { DELIVERY_DATE_INVALID, updateDeliveryDate, updateDraftField, type DraftFieldDeps, type DraftFieldRecord, type DraftSyllabus } from "./draftField"
import type { IdentificationSource } from "./identificationCard"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const SUBJECT = "a0000000-0000-4000-8000-000000000001"
const NEW_VALUE = "01a1c5ba-eeee-7000-8000-000000000001"
const TEXT_FIELD = fieldId(8)
const UNITS_FIELD = fieldId(6)
const INSTITUTIONAL_FIELD = fieldId(15)
const SAVED_AT = "2027-01-15T10:00:00+00:00"

let world: FakeWorld
let templates: FakeTemplateWorld
let facts: DraftSyllabus | null
let locked: { id: string; state: string; version: number; subjectId: string; started?: boolean } | null
let fields: Map<string, DraftFieldRecord>
let values: Map<string, unknown>
let log: string[]
let saved: { syllabusId: string; fieldId: string; document: PhpRecord; newId: string; fingerprint?: string }[]
let drafts: { id: string; version: number; savedAt: number }[]
let deliveryDates: { id: string; date: string }[]
let states: string[]
let committed: boolean
let today: string
let teachers: IdentificationSource["teachers"]

const doc = (text: string): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

function liveField(index: number): DraftFieldRecord {
  const field = goldenTemplate().sections.flatMap((section) => section.blocks.flatMap((block) => block.fields))[index]
  return { id: field.id, templateId: TEMPLATE_ID, responsible: field.responsible, content: field.content, key: field.key, live: true }
}

function deps(): DraftFieldDeps {
  return {
    bridge: fakeDeps(world),
    templates: fakeTemplateStore(templates),
    today: () => today,
    now: () => Date.parse(SAVED_AT) / 1000,
    newId: () => NEW_VALUE,
    store: {
      syllabus: async (id, userId) => {
        log.push(`facts:${userId}`)
        return facts !== null && facts.id === id.toLowerCase() ? facts : null
      },
      field: async (id) => fields.get(id.toLowerCase()) ?? null,
      storedValue: async (syllabusId, field) => {
        log.push("stored")
        return values.get(`${syllabusId}:${field}`) ?? null
      },
      identification: async () => ({ context: { subject: { name: "Redes" }, career: { name: "Software" } }, parallelCode: "A", parallelShift: "matutina", teachers, formation: "Magíster", campus: null, corequisites: null }),
      transaction: async (work) => {
        log.push("begin")
        const before = new Map(values)
        const writes = [saved.length, drafts.length, deliveryDates.length]
        try {
          const result = await work({
            lockSyllabus: async (id) => {
              log.push(`lock:${id}`)
              return locked
            },
            templateStore: fakeTemplateStore(templates),
            values: async (syllabusId) => new Map([...values].filter(([key]) => key.startsWith(`${syllabusId}:`)).map(([key, value]) => [key.slice(syllabusId.length + 1), value])),
            valueExists: async (syllabusId, field) => {
              log.push("exists")
              return values.has(`${syllabusId}:${field}`)
            },
            saveValue: async (syllabusId, field, document, newId, fingerprint) => {
              log.push("save")
              saved.push({ syllabusId, fieldId: field, document, newId, ...(fingerprint === definitionHash(fields.get(field)?.content) ? {} : { fingerprint }) })
              values.set(`${syllabusId}:${field}`, document)
            },
            saveDeliveryDate: async (id, date) => {
              log.push("date")
              deliveryDates.push({ id, date })
            },
            saveDraft: async (id, version, savedAt, state) => {
              log.push("draft")
              drafts.push({ id, version, savedAt })
              states.push(state)
            },
          })
          committed = true
          log.push("commit")
          return result
        } catch (error) {
          values.clear()
          for (const [key, value] of before) values.set(key, value)
          saved.length = writes[0]
          drafts.length = writes[1]
          deliveryDates.length = writes[2]
          log.push("rollback")
          throw error
        }
      },
    },
  }
}

async function patch(body: unknown, { field = TEXT_FIELD, syllabus = SYLLABUS, headers = {} }: { field?: string; syllabus?: string; headers?: Record<string, string> } = {}) {
  const base = apiRequest(`/api/v1/teacher/syllabi/${syllabus}/fields/${field}`, {
    method: "PATCH",
    cookie,
    headers: { "content-type": "application/json", "x-csrf-token": golden.csrfToken, ...headers },
  })
  const response = await updateDraftField(new Request(base, { body: typeof body === "string" ? body : JSON.stringify(body) }), syllabus, field, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "docente", careerId: CAREER })],
  }
  templates = { template: goldenTemplate(), values: [] }
  facts = {
    id: SYLLABUS,
    state: "borrador",
    careerId: CAREER,
    convocationState: "abierto",
    processState: "abierto",
    dueOn: "2027-01-20",
    currentTeacher: true,
    writtenByUser: false,
    hasLibrarySubmission: false,
    subjectId: SUBJECT,
  }
  locked = { id: SYLLABUS, state: "borrador", version: 3, subjectId: SUBJECT }
  fields = new Map([TEXT_FIELD, UNITS_FIELD, INSTITUTIONAL_FIELD].map((id, index) => [id, liveField([8, 6, 15][index])]))
  values = new Map()
  log = []
  saved = []
  drafts = []
  deliveryDates = []
  states = []
  committed = false
  today = "2027-01-15"
  teachers = [{ name: "Ana Pérez", email: "ana@ueb.edu.ec" }]
})

describe("PATCH /api/v1/teacher/syllabi/{syllabus}/fields/{field}", () => {
  it("autosaves the field with the fingerprint of its definition, bumps the draft version and answers with the resolved document", async () => {
    const template = goldenTemplate()
    if (template.definition) delete template.definition.response_policy
    templates.template = template
    const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "variable", attrs: { id: "nombre_docente" } }] }] }
    template.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields)).find((field) => field.id === TEXT_FIELD)!.content = content
    fields.set(TEXT_FIELD, { ...fields.get(TEXT_FIELD)!, content })
    const value = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Docente: " }, { type: "variable", attrs: { id: "nombre_docente" } }] }] }
    const { status, text, json } = await patch({ version_bloqueo: 3, value })
    expect(status).toBe(200)
    expect(log).toEqual([`facts:${golden.userId}`, "begin", `lock:${SYLLABUS}`, "save", "draft", "commit", "stored"])
    const normalized = {
      type: "doc",
      content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Docente: " }, { type: "variable", attrs: { id: "nombre_docente", label: "nombre_docente" } }] }],
      attrs: { ownText: true },
    }
    expect(saved).toEqual([{ syllabusId: SYLLABUS, fieldId: TEXT_FIELD, document: normalized, newId: NEW_VALUE }])
    expect(drafts).toEqual([{ id: SYLLABUS, version: 4, savedAt: Date.parse(SAVED_AT) / 1000 }])
    expect(Object.keys(json ?? {})).toEqual(["message", "estado", "version_bloqueo", "guardado_en", "document"])
    expect(json?.estado).toBe("borrador")
    expect(states).toEqual(["borrador"])
    expect(json?.message).toBe("Borrador guardado.")
    expect(json?.version_bloqueo).toBe(4)
    expect(json?.guardado_en).toBe(SAVED_AT)
    expect(json?.document).toEqual({
      type: "doc",
      content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Docente: " }, { type: "text", text: "Ana Pérez", marks: [] }] }],
    })
    expect(text).toBe(JSON.stringify(JSON.parse(text)))
  })

  describe("a syllabus the teacher opened but has not written yet", () => {
    beforeEach(() => {
      facts = { ...facts!, state: "sin_iniciar", started: true }
      locked = { id: SYLLABUS, state: "sin_iniciar", version: 1, subjectId: SUBJECT, started: true }
    })

    it("turns into a draft with the first save that changes what is stored", async () => {
      values.set(`${SYLLABUS}:${TEXT_FIELD}`, doc("Lo que vino del periodo anterior."))
      const { status, json } = await patch({ version_bloqueo: 1, value: doc("Lo que vino del periodo anterior, ajustado.") })
      expect(status).toBe(200)
      expect(json?.estado).toBe("borrador")
      expect(json?.version_bloqueo).toBe(2)
      expect(states).toEqual(["borrador"])
      expect(drafts).toEqual([{ id: SYLLABUS, version: 2, savedAt: Date.parse(SAVED_AT) / 1000 }])
      expect(saved).toHaveLength(1)
    })

    it("turns into a draft when the teacher writes a field that had nothing stored", async () => {
      const { status, json } = await patch({ version_bloqueo: 1, value: doc("Primera palabra") })
      expect(status).toBe(200)
      expect(json?.estado).toBe("borrador")
      expect(states).toEqual(["borrador"])
    })

    it("stays not started when the save repeats the stored value", async () => {
      const first = await patch({ version_bloqueo: 1, value: doc("Igual que antes.") })
      expect(first.json?.estado).toBe("borrador")
      locked = { id: SYLLABUS, state: "sin_iniciar", version: 2, subjectId: SUBJECT, started: true }
      states.length = 0
      const { status, json } = await patch({ version_bloqueo: 2, value: doc("Igual que antes.") })
      expect(status).toBe(200)
      expect(json?.estado).toBe("sin_iniciar")
      expect(states).toEqual(["sin_iniciar"])
    })

    it("stays not started when the save sends the empty field the template already shows", async () => {
      const template = goldenTemplate()
      if (template.definition) delete template.definition.response_policy
      templates.template = template
      const { status, json } = await patch({ version_bloqueo: 1, value: liveField(8).content })
      expect(status).toBe(200)
      expect(json?.estado).toBe("sin_iniciar")
      expect(states).toEqual(["sin_iniciar"])
    })

    it("refuses a syllabus that was never opened, because it has not been prepared", async () => {
      facts = { ...facts!, started: false }
      const { status } = await patch({ version_bloqueo: 1, value: doc("Texto") })
      expect(status).toBe(403)
      expect(saved).toEqual([])
    })
  })

  it("answers a stale version with the recoverable conflict and writes nothing", async () => {
    const { status, text } = await patch({ version_bloqueo: 1, value: doc("Escritura obsoleta.") })
    expect(status).toBe(409)
    expect(text).toBe(
      JSON.stringify({ message: "El borrador cambió en otra sesión. Recarga antes de continuar.", code: "conflicto_version_borrador", version_bloqueo_actual: 3 }),
    )
    expect(saved).toEqual([])
    expect(drafts).toEqual([])
    expect(log).toContain("rollback")
  })

  it("keeps only the message of the conflict when the client does not expect JSON", async () => {
    const { status, text } = await patch({ version_bloqueo: 1, value: doc("x") }, { headers: { accept: "text/html" } })
    expect(status).toBe(409)
    expect(text).toBe(JSON.stringify({ message: "El borrador cambió en otra sesión. Recarga antes de continuar." }))
  })

  it("saves the empty document when the value is null", async () => {
    const { status } = await patch({ version_bloqueo: 3, value: null })
    expect(status).toBe(200)
    expect(saved[0].document).toEqual({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" } }], attrs: { teacherEdits: true } })
  })

  it("does not let the teacher add system data that the field does not bring", async () => {
    const { status, json } = await patch({ version_bloqueo: 3, value: { type: "doc", content: [{ type: "paragraph", content: [{ type: "variable", attrs: { id: "nombre_docente" } }] }] } })
    expect(status).toBe(422)
    expect(json?.errors).toEqual({ value: ["Use solo los datos del sistema que ya trae este campo en la plantilla."] })
    expect(log).toContain("rollback")
    expect(saved).toEqual([])
  })

  it("rejects a variable that does not exist before locking anything", async () => {
    const { status, json } = await patch({ version_bloqueo: 3, value: { type: "doc", content: [{ type: "paragraph", content: [{ type: "variable", attrs: { id: "variable_inexistente" } }] }] } })
    expect(status).toBe(422)
    expect(Object.keys(json?.errors as object)).toEqual(["value"])
    expect(log).not.toContain("begin")
  })

  it("rejects HTML sent as the value without writing", async () => {
    const { status, json } = await patch({ version_bloqueo: 3, value: "<script>contenido no permitido</script>" })
    expect(status).toBe(422)
    expect(Object.keys(json?.errors as object)).toEqual(["value"])
    expect(saved).toEqual([])
  })

  it("validates the lock version and the presence of the value", async () => {
    const { status, json } = await patch({ version_bloqueo: "x" })
    expect(status).toBe(422)
    expect(json).toEqual({
      message: "El campo versión de edición debe ser un número entero. (y 1 error más)",
      errors: { version_bloqueo: ["El campo versión de edición debe ser un número entero."], value: ["El campo valor debe estar presente."] },
    })
  })

  it("denies a field that belongs to the institution", async () => {
    const { status, json } = await patch({ version_bloqueo: 3, value: doc("Intento de sobrescritura") }, { field: INSTITUTIONAL_FIELD })
    expect(status).toBe(422)
    expect(json).toEqual({
      message: "Este campo pertenece a Coordinación o a la institución y el docente no puede cambiarlo.",
      errors: { field: ["Este campo pertenece a Coordinación o a la institución y el docente no puede cambiarlo."] },
    })
    expect(saved).toEqual([])
  })

  it("denies a field of another template or a retired one the syllabus never answered", async () => {
    fields.set(TEXT_FIELD, { ...liveField(8), templateId: "01a1c5ba-10b4-7129-925f-000000000000" })
    expect((await patch({ version_bloqueo: 3, value: doc("x") })).json?.errors).toEqual({ field: ["El campo no pertenece a la plantilla vigente."] })
    fields.set(TEXT_FIELD, { ...liveField(8), live: false })
    expect((await patch({ version_bloqueo: 3, value: doc("x") })).json?.errors).toEqual({ field: ["El campo no pertenece a la plantilla vigente."] })
    values.set(`${SYLLABUS}:${TEXT_FIELD}`, doc("antes"))
    expect((await patch({ version_bloqueo: 3, value: doc("x") })).status).toBe(200)
  })

  it("keeps the blocks defined by the template", async () => {
    const template = goldenTemplate()
    if (template.definition) delete template.definition.response_policy
    templates.template = template
    const { status, json } = await patch({ version_bloqueo: 3, value: doc("Sin bloque") }, { field: UNITS_FIELD })
    expect(status).toBe(422)
    expect(json?.errors).toEqual({ value: ["Los bloques de este campo los define la plantilla; el docente solo los responde."] })
  })

  it("rejects a syllabus that stopped being editable while waiting for the lock", async () => {
    locked = { id: SYLLABUS, state: "en_revision", version: 3, subjectId: SUBJECT }
    expect((await patch({ version_bloqueo: 3, value: doc("x") })).json?.errors).toEqual({ syllabus: ["El expediente no está en estado editable."] })
  })

  it("forbids a coordinator, a paused process, an expired deadline and a sent syllabus", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    expect((await patch({ version_bloqueo: 3, value: "PV-16 no autorizado" })).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ role: "docente", careerId: CAREER })]
    facts = { ...(facts as DraftSyllabus), processState: "pausado" }
    expect((await patch({ version_bloqueo: 3, value: doc("x") })).status).toBe(403)
    facts = { ...(facts as DraftSyllabus), processState: "abierto" }
    today = "2027-01-21"
    expect((await patch({ version_bloqueo: 3, value: doc("x") })).status).toBe(403)
    today = "2027-01-20"
    facts = { ...(facts as DraftSyllabus), state: "en_revision" }
    expect((await patch({ version_bloqueo: 3, value: doc("x") })).text).toBe(FORBIDDEN)
    facts = { ...(facts as DraftSyllabus), state: "correccion_solicitada", currentTeacher: false }
    expect((await patch({ version_bloqueo: 3, value: doc("x") })).status).toBe(403)
    expect(saved).toEqual([])
  })

  it("a teacher cannot save a field while the process is paused or once the period is closed", async () => {
    world.assignments = [makeAssignment({ role: "docente", careerId: CAREER })]
    for (const states of [
      { convocationState: "abierto", processState: "pausado" },
      { convocationState: "abierto", processState: "cerrado" },
      { convocationState: "cerrado", processState: "cerrado" },
    ]) {
      facts = { ...(facts as DraftSyllabus), ...states }
      expect((await patch({ version_bloqueo: 3, value: doc("x") })).status).toBe(403)
    }
    expect(saved).toEqual([])
  })

  it("answers Laravel's 404 for unknown records and reads form bodies natively", async () => {
    expect(await patch({ version_bloqueo: 3, value: doc("x") }, { syllabus: "50000000-0000-4000-8000-00000000ffff" })).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect((await patch({ version_bloqueo: 3, value: doc("x") }, { field: "01a1c5ba-0000-7000-8000-00000000ffff" })).status).toBe(404)
    expect(await patch({ version_bloqueo: 3, value: doc("x") }, { syllabus: "no-es-uuid" })).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect((await patch("version_bloqueo=3", { headers: { "content-type": "application/x-www-form-urlencoded" } })).status).toBe(422)
    expect(saved).toEqual([])
    expect(committed).toBe(false)
  })
})

describe("PATCH a field whose old template stored a character limit", () => {
  const limitTo = (limit: number) => {
    const template = goldenTemplate()
    template.definition!.field_limits = { tecnicas_ensenanza: limit }
    template.definition!.teacher_fields = ["tecnicas_ensenanza"]
    templates.template = template
  }

  it("saves a text longer than the stored limit: limits no longer apply", async () => {
    limitTo(5)
    values.set(`${SYLLABUS}:${TEXT_FIELD}`, doc("abc"))
    const result = await patch({ version_bloqueo: 3, value: doc("Aprendizaje basado en problemas") })
    expect(result.status).toBe(200)
    expect(JSON.stringify(values.get(`${SYLLABUS}:${TEXT_FIELD}`))).toContain("Aprendizaje basado en problemas")
    expect(committed).toBe(true)
  })

  it("opens the field without a character counter limit", () => {
    limitTo(5)
    const template = templates.template!
    const section = template.sections.find((item) => item.blocks.some((block) => block.fields.some((field) => field.id === TEXT_FIELD)))!
    const field = (syllabusSectionPayload(section, () => doc("Texto"), {}, template.definition!, {}).fields as PhpRecord[]).find((item) => item.id === TEXT_FIELD)!
    expect(field.teacher_editable).toBe(true)
    expect(field).not.toHaveProperty("max_length")
  })

  it("still saves a short answer like any other field", async () => {
    limitTo(50)
    const result = await patch({ version_bloqueo: 3, value: doc("Debate") })
    expect(result.status).toBe(200)
    expect(saved).toHaveLength(1)
    expect(committed).toBe(true)
  })
})

describe("un campo que el docente edita sobre el texto de la plantilla", () => {
  const administrationWrites = (text: string) => {
    const content = doc(text)
    templates.template!.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields)).find((field) => field.id === TEXT_FIELD)!.content = content
    fields.set(TEXT_FIELD, { ...fields.get(TEXT_FIELD)!, content })
  }
  const stored = () => values.get(`${SYLLABUS}:${TEXT_FIELD}`) as PhpRecord
  const ownMark = () => (stored().attrs as PhpRecord | undefined)?.ownText

  beforeEach(() => administrationWrites("Texto de la plantilla"))

  it("guarda el texto del docente marcado por el servidor y lo conserva al cambiar el original", async () => {
    const { status } = await patch({ version_bloqueo: 3, value: doc("Mi texto") })
    expect(status).toBe(200)
    expect(JSON.stringify(stored().content)).toContain("Mi texto")
    expect(ownMark()).toBe(true)
    administrationWrites("Texto nuevo de la plantilla")
    await patch({ version_bloqueo: 3, value: doc("Mi texto ampliado") })
    expect(JSON.stringify(stored().content)).toContain("Mi texto ampliado")
    expect(ownMark()).toBe(true)
  })

  it("no confía en la marca del cliente: el texto original sigue siendo el de la plantilla", async () => {
    await patch({ version_bloqueo: 3, value: { ...doc("Texto de la plantilla"), attrs: { ownText: true } } })
    expect(ownMark()).toBeUndefined()
  })

  it("al abrir el sílabo recibe el texto de Coordinación o el suyo, sin límite de caracteres ni plantilla de espacios", () => {
    const template = goldenTemplate()
    const section = template.sections.find((item) => item.blocks.some((block) => block.fields.some((field) => field.id === TEXT_FIELD)))!
    const original = { ...doc("Texto de Coordinación"), attrs: { edited: true, teacherEdits: true } }
    const read = (held: unknown) =>
      (syllabusSectionPayload(section, () => held, {}, template.definition!, { [TEXT_FIELD]: original }).fields as PhpRecord[]).find((field) => field.id === TEXT_FIELD)!

    const untouched = read({ ...doc("Una versión anterior sin tocar"), attrs: { teacherEdits: true } })
    expect(untouched).toMatchObject({ teacher_editable: true, teacher_edits: true })
    expect(untouched).not.toHaveProperty("template")
    expect(untouched).not.toHaveProperty("max_length")
    expect(JSON.stringify(untouched.value)).toContain("Texto de Coordinación")

    const own = read({ ...doc("Mi texto"), attrs: { ownText: true } })
    expect(JSON.stringify(own.value)).toContain("Mi texto")
  })

  it("un valor antiguo por materia con «El docente puede editar» apagado ya no le impide cambiarlo", async () => {
    templates.values = [{ fieldId: TEXT_FIELD, subjectId: SUBJECT, value: { ...doc("Texto fijo"), attrs: { edited: true, teacherLocked: true } } }]
    expect((await patch({ version_bloqueo: 3, value: doc("Mi texto") })).status).toBe(200)
    expect(JSON.stringify(stored().content)).toContain("Mi texto")
    expect(ownMark()).toBe(true)
  })
})

describe("un campo con una tabla que admite filas y que el docente puede editar", () => {
  const cell = (type: string, text: string): PhpRecord => ({ type, content: [text === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text }] }] })
  const grid = (...rows: string[]): PhpRecord => ({ type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [cell("tableHeader", "Actividad")] }, ...rows.map((text) => ({ type: "tableRow", content: [cell("tableCell", text)] }))] }] })

  beforeEach(() => {
    const content = grid("")
    templates.template!.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields)).find((field) => field.id === TEXT_FIELD)!.content = content
    fields.set(TEXT_FIELD, { ...fields.get(TEXT_FIELD)!, content })
  })

  it("guarda las filas que el docente agrega", async () => {
    const { status } = await patch({ version_bloqueo: 3, value: grid("Lectura", "Foro", "Taller") })
    expect(status).toBe(200)
    expect(JSON.stringify(values.get(`${SYLLABUS}:${TEXT_FIELD}`))).toContain("Taller")
  })

  it("no guarda la tabla sin filas", async () => {
    expect((await patch({ version_bloqueo: 3, value: grid() })).status).toBe(422)
    expect(saved).toEqual([])
  })
})

describe("PATCH /api/v1/teacher/syllabi/{syllabus}/delivery-date", () => {
  async function choose(body: unknown) {
    const base = apiRequest(`/api/v1/teacher/syllabi/${SYLLABUS}/delivery-date`, {
      method: "PATCH",
      cookie,
      headers: { "content-type": "application/json", "x-csrf-token": golden.csrfToken },
    })
    const response = await updateDeliveryDate(new Request(base, { body: JSON.stringify(body) }), SYLLABUS, deps())
    const text = await response.text()
    return { status: response.status, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
  }

  it("guarda la fecha que eligió el docente y sube la versión del borrador", async () => {
    const { status, json } = await choose({ version_bloqueo: 3, fecha_entrega: "2027-01-14" })
    expect(status).toBe(200)
    expect(deliveryDates).toEqual([{ id: SYLLABUS, date: "2027-01-14" }])
    expect(drafts).toEqual([{ id: SYLLABUS, version: 4, savedAt: Date.parse(SAVED_AT) / 1000 }])
    expect(json).toEqual({ message: "Borrador guardado.", estado: "borrador", version_bloqueo: 4, guardado_en: SAVED_AT, fecha_entrega: "2027-01-14" })
  })

  it("un sílabo sin iniciar pasa a borrador al elegir la fecha", async () => {
    locked = { id: SYLLABUS, state: "sin_iniciar", version: 3, subjectId: SUBJECT, started: true }
    await choose({ version_bloqueo: 3, fecha_entrega: "2027-01-14" })
    expect(states).toEqual(["borrador"])
  })

  it("rechaza una fecha que no es del calendario sin guardar nada", async () => {
    for (const fecha_entrega of ["", "14-01-2027", "2027-02-30", null]) {
      const { status, json } = await choose({ version_bloqueo: 3, fecha_entrega })
      expect(status).toBe(422)
      expect(json?.errors).toEqual({ fecha_entrega: [DELIVERY_DATE_INVALID] })
    }
    expect(deliveryDates).toEqual([])
    expect(drafts).toEqual([])
  })

  it("con otra versión del borrador responde conflicto y no guarda", async () => {
    const { status } = await choose({ version_bloqueo: 2, fecha_entrega: "2027-01-14" })
    expect(status).toBe(409)
    expect(deliveryDates).toEqual([])
    expect(log).toContain("rollback")
  })

  it("un sílabo enviado ya no puede cambiarla", async () => {
    facts = { ...facts!, state: "en_revision" }
    expect((await choose({ version_bloqueo: 3, fecha_entrega: "2027-01-14" })).status).toBe(403)
    expect(deliveryDates).toEqual([])
  })
})

describe("the answers of the new form follow every saved field", () => {
  const KEY = "tecnicas_ensenanza"
  const BODY = { version_bloqueo: 3, value: doc("Aprendizaje basado en problemas") }
  const formWith = (tipo: string) => ({ secciones: [{ clave: "metodologia", titulo: "Metodología", preguntas: [{ clave: KEY, nombre: "Técnicas", tipo, obligatoria: true, ia_puede_leer: false }] }] })
  let form: unknown
  let answers: Record<string, unknown>

  function withAnswers(): DraftFieldDeps {
    const plain = deps()
    return {
      ...plain,
      store: {
        ...plain.store,
        transaction: (work) =>
          plain.store.transaction((tx) =>
            work({
              ...tx,
              templateForm: async () => form,
              storedAnswers: async () => ({ ...answers }),
              saveAnswer: async (_syllabus, clave, value) => {
                log.push(`answer:${clave}`)
                if (value === undefined) delete answers[clave]
                else answers[clave] = value
              },
            }),
          ),
      },
    }
  }

  async function patchWith(target: DraftFieldDeps, body: unknown) {
    const base = apiRequest(`/api/v1/teacher/syllabi/${SYLLABUS}/fields/${TEXT_FIELD}`, { method: "PATCH", cookie, headers: { "content-type": "application/json", "x-csrf-token": golden.csrfToken } })
    const response = await updateDraftField(new Request(base, { body: JSON.stringify(body) }), SYLLABUS, TEXT_FIELD, target)
    return { status: response.status, text: await response.text() }
  }

  beforeEach(() => {
    form = formWith("parrafo")
    answers = { otra: "Se queda" }
  })

  it("sets the answer of the question with the field's key in the same transaction", async () => {
    expect((await patchWith(withAnswers(), BODY)).status).toBe(200)

    expect(log).toEqual([`facts:${golden.userId}`, "begin", `lock:${SYLLABUS}`, "save", `answer:${KEY}`, "draft", "commit", "stored"])
    expect(answers[KEY]).toMatchObject({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Aprendizaje basado en problemas" }] }] })
    expect(answers.otra).toBe("Se queda")
  })

  it("removes the answer when the saved field is empty or its value cannot be taken", async () => {
    answers[KEY] = "Antes"
    await patchWith(withAnswers(), { version_bloqueo: 3, value: null })
    expect(answers).toEqual({ otra: "Se queda" })

    answers[KEY] = "Antes"
    form = formWith("numero")
    await patchWith(withAnswers(), BODY)
    expect(answers).toEqual({ otra: "Se queda" })
  })

  it("leaves the answers alone when the form has no question with the field's key", async () => {
    form = { secciones: [{ clave: "otra", titulo: "Otra", preguntas: [] }] }

    expect((await patchWith(withAnswers(), BODY)).status).toBe(200)
    expect(answers).toEqual({ otra: "Se queda" })
    expect(log).not.toContain(`answer:${KEY}`)
  })

  it("answers the PATCH byte for byte the same with and without a form", async () => {
    const without = await patchWith(deps(), BODY)

    expect(await patchWith(withAnswers(), BODY)).toEqual(without)
    expect(without.status).toBe(200)
  })

  it("never lets a missing or invalid form break the save", async () => {
    const reference = await patchWith(deps(), BODY)
    for (const broken of [null, { secciones: "no" }, { secciones: [{ clave: "Mal Clave", titulo: "", preguntas: [{ clave: KEY }] }] }]) {
      form = broken
      expect(await patchWith(withAnswers(), BODY)).toEqual(reference)
    }
    expect(answers).toEqual({ otra: "Se queda" })
    expect(saved).toHaveLength(4)
  })
})
