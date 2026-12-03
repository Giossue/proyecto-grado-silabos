// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { TEACHER_LOCKED_EMPTY, TEACHER_OPTIONS_EMPTY, TEACHER_OPTIONS_LOCKED } from "@silabos/shared/lib/responseKinds"
import type { Db } from "../../prisma/db"
import { draftDocument } from "../syllabus/draftField"
import type { PhpRecord } from "./phpValues"
import { careerProfileBlock, showSubjectProfile } from "./subjectProfile"
import { profileProgress, profileTemplates } from "./subjectProfileFields"
import { syllabusSectionPayload, teacherEditable, type TemplateField } from "./templatePresentation"
import { hasOwnText } from "./teacherText"
import { updateSubjectProfile, type SubjectProfileTx, type SubjectProfileWriteDeps } from "./subjectProfileWrites"
import { fakeTemplateStore, fieldId, goldenFields, goldenTemplate, type FakeTemplateWorld } from "./testing"

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"
const FIRST = "01a1c5bc-7a00-7000-8000-0000000000aa"

const index = (key: string) => goldenFields.findIndex((field) => field.key === key)
const DESCRIPCION = fieldId(index("descripcion"))
const SOLO_TEXTO = fieldId(index("sin_espacios"))

const line = (text: string): PhpRecord => ({ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text }] })
const doc = (...texts: string[]): PhpRecord => ({ type: "doc", content: texts.map(line) })
const space = (value = ""): PhpRecord => ({ type: "response", attrs: { kind: "texto", options: [], value } })
const textOf = (value: unknown): string => JSON.stringify((value as PhpRecord | null)?.content ?? null)

let world: FakeWorld
let templates: FakeTemplateWorld

function deps(): SubjectProfileWriteDeps {
  const periodDb = { $queryRaw: async () => [{ processState: "abierto", convocationState: "abierto" }] } as unknown as Db
  const tx: SubjectProfileTx = {
    store: fakeTemplateStore(templates),
    lockSubject: async () => ({ careerId: CAREER }),
    careerActive: async () => true,
    careerBlock: (careerId) => careerProfileBlock(periodDb, careerId),
    deleteValue: async (subjectId, field) => {
      templates.values = templates.values.filter((value) => !(value.subjectId === subjectId && value.fieldId === field))
    },
    saveValue: async (subjectId, field, document) => {
      templates.values = [...templates.values.filter((value) => !(value.subjectId === subjectId && value.fieldId === field)), { fieldId: field, subjectId, value: document }]
    },
    keepContent: async (_confirmed, _careerId, _subjectIds, change) => change(),
  }
  return {
    bridge: fakeDeps(world),
    store: fakeTemplateStore(templates),
    subjectCareer: async () => CAREER,
    careerActive: async () => true,
    careerBlock: (careerId) => careerProfileBlock(periodDb, careerId),
    transaction: (work) => work(tx),
  }
}

async function put(values: Record<string, unknown>) {
  const request = new Request(
    apiRequest(`/api/v1/academic/asignaturas/${FIRST}/ficha`, { cookie, method: "PUT", headers: { "x-csrf-token": golden.csrfToken, "content-type": "application/json" } }),
    { body: JSON.stringify({ values }) },
  )
  const response = await updateSubjectProfile(request, FIRST, deps())
  return { status: response.status, json: (await response.json()) as Record<string, unknown> }
}

async function shownValues(): Promise<Record<string, PhpRecord | null>> {
  const response = await showSubjectProfile(apiRequest(`/api/v1/academic/asignaturas/${FIRST}/ficha`, { cookie }), FIRST, deps())
  return ((await response.json()) as { values: Record<string, PhpRecord | null> }).values
}

const stored = (field: string): PhpRecord | undefined => templates.values.find((value) => value.subjectId === FIRST && value.fieldId === field)?.value as PhpRecord | undefined
const keep = (field: string, value: PhpRecord) => templates.values.push({ fieldId: field, subjectId: FIRST, value })
const context = () => ({ template: templates.template!, definition: templates.template!.definition, store: fakeTemplateStore(templates) })
const teacherTemplates = () => profileTemplates(context())
const fieldOf = (id: string) => templates.template!.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields)).find((item) => item.id === id)!

async function teacherSees(id: string, held: unknown = null): Promise<PhpRecord> {
  const field = fieldOf(id)
  const section = { id: "s", key: "s", title: "S", orientation: "portrait", position: 1, blocks: [{ id: field.blockId, key: field.key, title: "", position: 1, fields: [field] }] }
  const setups = await teacherTemplates()
  return (syllabusSectionPayload(section, () => held ?? setups[id] ?? field.content, {}, templates.template!.definition, setups).fields as PhpRecord[])[0]
}

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "coordinador", careerId: CAREER })],
  }
  templates = { template: goldenTemplate(), values: [] }
})

describe("«El docente puede editar», encendido por omisión", () => {
  it("sin nada guardado el campo no queda pendiente y el docente lo recibe en un editor", async () => {
    const progress = (await profileProgress(context(), [FIRST])).get(FIRST)!
    expect(progress.filled).toBe(progress.total)
    const field = await teacherSees(SOLO_TEXTO)
    expect(field).toMatchObject({ teacher_edits: true, teacher_editable: true })
    expect(textOf(field.value)).toContain("Solo texto")
  })

  it("el docente cambia el texto de Coordinación y queda como texto propio", async () => {
    await put({ [SOLO_TEXTO]: doc("Texto de Coordinación") })
    const template = (await teacherTemplates())[SOLO_TEXTO]
    const own = draftDocument(fieldOf(SOLO_TEXTO), template, doc("Texto de Coordinación", "Agregado por el docente"), templates.template!.definition)
    expect(hasOwnText(own)).toBe(true)
    expect(textOf(own)).toContain("Agregado por el docente")
  })

  it("apagado se guarda la marca, pero el valor por materia ya no llega al docente: sigue editando el texto de la plantilla", async () => {
    const saved = await put({ [SOLO_TEXTO]: { ...doc("Texto fijo"), attrs: { teacherLocked: true } } })
    expect(saved.status).toBe(200)
    expect(stored(SOLO_TEXTO)?.attrs).toMatchObject({ teacherLocked: true })
    expect((await shownValues())[SOLO_TEXTO]?.attrs).toMatchObject({ teacherLocked: true })
    const setups = await teacherTemplates()
    expect(teacherEditable(fieldOf(SOLO_TEXTO) as TemplateField, setups)).toBe(true)
    const field = await teacherSees(SOLO_TEXTO)
    expect(field).toMatchObject({ teacher_edits: true, teacher_editable: true })
    expect(textOf(field.value)).toContain("Solo texto")
    expect(textOf(field.value)).not.toContain("Texto fijo")
  })

  it("apagado no se guarda sin texto, porque el docente no tendría nada que hacer", async () => {
    const saved = await put({ [SOLO_TEXTO]: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "   " }] }], attrs: { teacherLocked: true } } })
    expect({ status: saved.status, errors: saved.json.errors }).toEqual({ status: 422, errors: { [`values.${SOLO_TEXTO}`]: [TEACHER_LOCKED_EMPTY] } })
    expect(stored(SOLO_TEXTO)).toBeUndefined()
    expect((await put({ [SOLO_TEXTO]: { type: "doc", content: [{ type: "paragraph" }] } })).status).toBe(200)
  })

  it("encendido de nuevo se quita la marca", async () => {
    await put({ [SOLO_TEXTO]: { ...doc("Texto fijo"), attrs: { teacherLocked: true } } })
    await put({ [SOLO_TEXTO]: doc("Texto fijo") })
    expect((stored(SOLO_TEXTO)?.attrs as PhpRecord | undefined)?.teacherLocked).toBeUndefined()
    expect((await teacherSees(SOLO_TEXTO)).teacher_edits).toBe(true)
  })
})

describe("opciones para el docente", () => {
  it("se guardan limpias, pero ya no llegan al docente: las opciones salen del banco de la carrera", async () => {
    const saved = await put({ [DESCRIPCION]: { ...doc("Elija el enfoque"), attrs: { teacherOptions: { kind: "una", options: [" Aula  invertida ", "Estudio de casos", "aula invertida"] } } } })
    expect(saved.status).toBe(200)
    const options = { kind: "una", options: ["Aula invertida", "Estudio de casos"] }
    expect(stored(DESCRIPCION)?.attrs).toEqual({ teacherOptions: options })
    expect((await shownValues())[DESCRIPCION]?.attrs).toEqual({ teacherOptions: options })
    const field = await teacherSees(DESCRIPCION)
    expect(field).toMatchObject({ teacher_edits: true })
    expect(field).not.toHaveProperty("teacher_options")
    expect(textOf(field.value)).not.toContain("Elija el enfoque")
  })

  it("no van con el campo apagado ni sin opciones escritas", async () => {
    const locked = await put({ [DESCRIPCION]: { ...doc("Texto"), attrs: { teacherLocked: true, teacherOptions: { kind: "varias", options: ["Taller"] } } } })
    expect({ status: locked.status, errors: locked.json.errors }).toEqual({ status: 422, errors: { [`values.${DESCRIPCION}`]: [TEACHER_OPTIONS_LOCKED] } })
    const empty = await put({ [DESCRIPCION]: { ...doc("Texto"), attrs: { teacherOptions: { kind: "varias", options: [" "] } } } })
    expect({ status: empty.status, errors: empty.json.errors }).toEqual({ status: 422, errors: { [`values.${DESCRIPCION}`]: [TEACHER_OPTIONS_EMPTY] } })
    expect(stored(DESCRIPCION)).toBeUndefined()
  })

  it("el docente guarda la opción pegada como texto normal", async () => {
    await put({ [DESCRIPCION]: { ...doc("Enfoque: "), attrs: { teacherOptions: { kind: "una", options: ["Aula invertida"] } } } })
    const template = (await teacherTemplates())[DESCRIPCION]
    const own = draftDocument(fieldOf(DESCRIPCION), template, doc("Enfoque: Aula invertida"), templates.template!.definition)
    expect(hasOwnText(own)).toBe(true)
    expect(textOf(own)).toContain("Enfoque: Aula invertida")
  })
})

describe("Coordinación ya no pone espacios «Texto libre»", () => {
  it("no se puede guardar uno nuevo", async () => {
    const saved = await put({ [DESCRIPCION]: { type: "doc", content: [{ type: "paragraph", content: [space()] }] } })
    expect(saved.status).toBe(422)
    expect(stored(DESCRIPCION)).toBeUndefined()
  })

  it("el espacio que ya estaba guardado se lee sin espacios, y el docente recibe el texto de la plantilla", async () => {
    keep(DESCRIPCION, { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Antes " }, space()] }] })
    keep(SOLO_TEXTO, { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [space()] }] })
    const values = await shownValues()
    expect(JSON.stringify(values[DESCRIPCION])).not.toContain("response")
    expect(textOf(values[DESCRIPCION])).toContain("Antes")
    expect(JSON.stringify(values[SOLO_TEXTO] ?? null)).not.toContain("response")
    const field = await teacherSees(DESCRIPCION)
    expect(field.teacher_edits).toBe(true)
    expect(textOf(field.value)).not.toContain("Antes")
    expect(JSON.stringify(field.value)).not.toContain("response")
  })

  it("lo que el docente escribió en el espacio se conserva como su texto", async () => {
    keep(DESCRIPCION, { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Antes " }, space()] }] })
    const held = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Antes " }, space("Lo que escribió el docente")] }] }
    const field = await teacherSees(DESCRIPCION, held)
    expect(field.teacher_edits).toBe(true)
    expect(textOf(field.value)).toContain("Lo que escribió el docente")
    expect(JSON.stringify(field.value)).not.toContain("response")
  })
})
