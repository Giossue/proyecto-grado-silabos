// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { fakeTemplateStore, FORMATION_CONTENT, FORMATION_FIELD_ID, goldenTemplate, withFormation, type FakeTemplateWorld } from "../configuration/testing"
import type { PhpRecord } from "../configuration/phpValues"
import type { DraftSyllabus } from "./draftField"
import { templateFields } from "../configuration/templatePresentation"
import { officialDefinition } from "../configuration/officialTemplate"
import { DELIVERY_DATE_MISSING, validateDraft, type DraftValidationDeps, type ValidationField } from "./draftValidation"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const SUBJECT = "a0000000-0000-4000-8000-000000000001"

let world: FakeWorld
let templates: FakeTemplateWorld
let facts: DraftSyllabus | null
let locked: { id: string; state: string; version: number; subjectId: string } | null
let values: Map<string, unknown>
let fields: ValidationField[]
let committed: boolean
let deliveryDate: string | null
let archived: boolean

const template = goldenTemplate()
const all = template.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields.map((field) => ({ field, section }))))
const pick = (key: string): ValidationField => {
  const { field, section } = all.find((item) => item.field.key === key)!
  return { id: field.id, key: field.key, responsible: field.responsible, content: field.content, displayName: field.label.trim() || section.title.trim() }
}
const METHODS = pick("metodologia")
const TECHNIQUES = pick("tecnicas_ensenanza")
const ETHICS = pick("conducta_etica")
const doc = (text: string): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

function deps(): DraftValidationDeps {
  return {
    bridge: fakeDeps(world),
    today: () => "2027-01-15",
    store: {
      syllabus: async (id) => (facts !== null && facts.id === id.toLowerCase() ? facts : null),
      transaction: async (work) => {
        const result = await work({
          lockSyllabus: async () => locked,
          templateStore: fakeTemplateStore(templates),
          documentFields: async () => fields,
          values: async () => values,
          deliveryDate: async () => deliveryDate,
          archived: async () => archived,
          identification: async () => ({ context: { subject: { name: "Redes" } }, parallelCode: "A", parallelShift: null, teachers: [], formation: null, campus: null, corequisites: null }),
        })
        committed = true
        return result
      },
    },
  }
}

async function validate(id = SYLLABUS) {
  const base = apiRequest(`/api/v1/teacher/syllabi/${id}/validate`, { method: "POST", cookie, headers: { "content-type": "application/json", "x-csrf-token": golden.csrfToken } })
  const response = await validateDraft(new Request(base, { body: "{}" }), id, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, ReturnType<typeof JSON.parse>>) : null }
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
  locked = { id: SYLLABUS, state: "borrador", version: 7, subjectId: SUBJECT }
  values = new Map()
  fields = [METHODS, TECHNIQUES, ETHICS]
  committed = false
  deliveryDate = "2027-01-14"
  archived = false
})

describe("POST teacher/syllabi/{syllabus}/validate", () => {
  it("reports every empty answer the teacher still has to write", async () => {
    const { status, json } = await validate()
    expect(status).toBe(200)
    expect(json).toEqual({
      message: "Validación completada. Revise los campos señalados.",
      validation: {
        version_bloqueo: 7,
        blocking_errors: 2,
        warnings: 0,
        results: [
          { field_id: METHODS.id, code: "campo_obligatorio_faltante", severity: "error", message: `«${METHODS.displayName}» está vacío. Complétalo antes de enviar.` },
          { field_id: TECHNIQUES.id, code: "campo_obligatorio_faltante", severity: "error", message: `«${TECHNIQUES.displayName}» está vacío. Complétalo antes de enviar.` },
        ],
      },
    })
    expect(committed).toBe(true)
  })

  it("sin la fecha de entrega del punto 12 no deja enviar", async () => {
    values = new Map([
      [METHODS.id, doc("Aprendizaje basado en problemas")],
      [TECHNIQUES.id, doc("Debate")],
    ])
    deliveryDate = null
    expect((await validate()).json!.validation).toEqual({
      version_bloqueo: 7,
      blocking_errors: 1,
      warnings: 0,
      results: [{ field_id: null, code: "fecha_entrega_faltante", severity: "error", message: DELIVERY_DATE_MISSING }],
    })
  })

  it("un borrador con respuestas de una plantilla anterior no muestra el punto 12 y no pide la fecha", async () => {
    values = new Map([
      [METHODS.id, doc("Aprendizaje basado en problemas")],
      [TECHNIQUES.id, doc("Debate")],
    ])
    deliveryDate = null
    archived = true
    expect((await validate()).json!.validation).toMatchObject({ blocking_errors: 0, results: [] })
  })

  it("si la plantilla no imprime la fecha de entrega, no la pide", async () => {
    values = new Map([
      [METHODS.id, doc("Aprendizaje basado en problemas")],
      [TECHNIQUES.id, doc("Debate")],
    ])
    deliveryDate = null
    const template = goldenTemplate()
    template.definition.variables = Object.fromEntries(Object.entries(template.definition.variables).filter(([, variable]) => variable.source !== "approval.submitted_on"))
    templates.template = template
    expect((await validate()).json!.validation).toMatchObject({ blocking_errors: 0, results: [] })
  })

  it("passes a complete draft without blocking errors", async () => {
    values = new Map([
      [METHODS.id, doc("Aprendizaje basado en problemas")],
      [TECHNIQUES.id, doc("Debate")],
    ])
    expect((await validate()).json).toEqual({
      message: "Validación completada sin errores bloqueantes.",
      validation: { version_bloqueo: 7, blocking_errors: 0, warnings: 0, results: [] },
    })
  })

  it("no longer flags answers over a character limit stored in an old template", async () => {
    templates.template!.definition!.field_limits = { metodologia: 10 }
    templates.template!.definition!.teacher_fields = ["metodologia"]
    values = new Map([
      [METHODS.id, doc("Aprendizaje basado en problemas")],
      [TECHNIQUES.id, doc("Debate")],
    ])
    const { json } = await validate()
    expect(json!.validation).toMatchObject({ blocking_errors: 0, results: [] })
  })

  it("asks for the teacher formation like any other empty field and no longer for a profile formation", async () => {
    templates.template = withFormation()
    const formation: ValidationField = { id: FORMATION_FIELD_ID, key: "formacion_docente", responsible: "carrera", content: FORMATION_CONTENT, displayName: "Formación y experiencia académica-investigativa" }
    fields = [METHODS, TECHNIQUES, formation]
    values = new Map([
      [METHODS.id, doc("Aprendizaje basado en problemas")],
      [TECHNIQUES.id, doc("Debate")],
    ])
    expect((await validate()).json!.validation.results).toEqual([
      { field_id: FORMATION_FIELD_ID, code: "campo_obligatorio_faltante", severity: "error", message: "«Formación y experiencia académica-investigativa» está vacío. Complétalo antes de enviar." },
    ])
    values.set(FORMATION_FIELD_ID, doc("Magíster en Redes"))
    expect((await validate()).json!.validation).toMatchObject({ blocking_errors: 0, results: [] })
  })

  it("forbids reviewers and syllabi outside the editable window", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    expect(await validate()).toMatchObject({ status: 403, text: '{"message":""}' })
    world.assignments = [makeAssignment({ role: "docente", careerId: CAREER })]
    facts = { ...facts!, processState: "pausado" }
    expect((await validate()).status).toBe(403)
  })

  it("answers Laravel's model 404 for unknown syllabi and validates the fields the store gives for drafts with archived answers", async () => {
    expect(await validate("no-es-uuid")).toMatchObject({ status: 404, text: MISSING_RECORD })
    facts = null
    expect(await validate()).toMatchObject({ status: 404, text: MISSING_RECORD })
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
    fields = [METHODS]
    const response = await validate()
    expect(response.status).toBe(200)
    expect(JSON.stringify(response.json)).not.toContain(ETHICS.id)
  })
})

describe("validar la tabla de identificación", () => {
  const IDENTIFICATION = pick("asignatura")
  const identification = (value: PhpRecord): PhpRecord => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind: "identificacion", props: [], value } }] })

  it("nombra la pregunta que falta y no la sección entera", async () => {
    fields = [IDENTIFICATION]
    expect((await validate()).json!.validation.results).toEqual([
      { field_id: IDENTIFICATION.id, code: "campo_obligatorio_faltante", severity: "error", message: "«Estudiantes con discapacidad» está vacío. Complétalo antes de enviar." },
    ])
    values = new Map([[IDENTIFICATION.id, identification({ disability: { answer: "no" } })]])
    expect((await validate()).json!.validation.results).toEqual([])
  })
})

describe("validar una tabla a la que el docente agregó filas", () => {
  const cell = (type: string, text: string): PhpRecord => ({ type, content: [text === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text }] }] })
  const grid = (...rows: string[]): PhpRecord => ({ type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [cell("tableHeader", "Actividad")] }, ...rows.map((text) => ({ type: "tableRow", content: [cell("tableCell", text)] }))] }] })

  it("no la marca como estructura cambiada", async () => {
    const content = grid("")
    templates.template!.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields)).find((field) => field.id === METHODS.id)!.content = content
    templates.values = [{ fieldId: METHODS.id, subjectId: SUBJECT, value: { ...grid("Lectura"), attrs: { teacherEdits: true } } }]
    fields = [{ ...METHODS, content }]
    values = new Map([[METHODS.id, { ...grid("Lectura", "Foro"), attrs: { ownText: true } }]])

    expect((await validate()).json!.validation.results).toEqual([])
  })
})

describe("validar un campo que llena solo el docente", () => {
  const line = (text: string): PhpRecord => (text === "" ? { type: "paragraph", attrs: { textAlign: "left" } } : { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text }] })
  const row = (type: string, ...texts: string[]): PhpRecord => ({ type: "tableRow", content: texts.map((text) => ({ type, content: [line(text)] })) })
  const grid = (...rows: PhpRecord[]): PhpRecord => ({ type: "doc", content: [{ type: "table", content: [row("tableHeader", "Resultado", "A"), ...rows] }] })
  const content = grid(...Array.from({ length: 4 }, () => row("tableCell", "", "")))

  function teacherOnlyTable() {
    const target = templateFields(templates.template!).find((field) => field.id === ETHICS.id)!
    Object.assign(target, { responsible: "carrera", content })
    templates.template!.definition = { ...templates.template!.definition, teacher_fields: [target.key] }
    fields = [{ ...ETHICS, responsible: "carrera", content }]
  }
  const codes = async () => ((await validate()).json!.validation.results as { code: string }[]).map((issue) => issue.code)

  it("pide llenar la tabla que sigue vacía, tenga las filas que tenga", async () => {
    teacherOnlyTable()
    expect(await codes()).toEqual(["campo_obligatorio_faltante"])
    values = new Map([[ETHICS.id, { ...grid(row("tableCell", "", "")), attrs: { ownText: true } }]])
    expect(await codes()).toEqual(["campo_obligatorio_faltante"])
  })

  it("acepta la tabla escrita con menos filas que la plantilla", async () => {
    teacherOnlyTable()
    values = new Map([[ETHICS.id, { ...grid(row("tableCell", "Analiza", "X")), attrs: { ownText: true } }]])
    expect(await codes()).toEqual([])
  })
})

describe("validar que los resultados de aprendizaje sean tantos como los objetivos específicos", () => {
  const listDoc = (kind: string, key: string, entries: string[]): PhpRecord => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind, props: [], value: { [key]: entries } } }] })
  const OBJECTIVES = pick("objetivos_especificos")
  const RESULTS = pick("resultados_aprendizaje")

  function linkedLists(withObjectives = true) {
    const official = officialDefinition().blocks
    const template = templates.template!
    template.definition = { ...template.definition, blocks: { ...template.definition.blocks, objetivos_especificos: official.objetivos_especificos, resultados_aprendizaje: official.resultados_aprendizaje } }
    const contents: Record<string, PhpRecord> = { [OBJECTIVES.id]: listDoc("objetivos_especificos", "objetivos", [""]), [RESULTS.id]: listDoc("resultados_aprendizaje", "resultados", [""]) }
    for (const field of templateFields(template)) if (contents[field.id] !== undefined) field.content = contents[field.id]!
    fields = [
      ...(withObjectives ? [{ ...OBJECTIVES, displayName: "Objetivos específicos", content: contents[OBJECTIVES.id]! }] : []),
      { ...RESULTS, displayName: "Resultados de aprendizaje", content: contents[RESULTS.id]! },
    ]
  }
  const issues = async () => (await validate()).json!.validation.results as { field_id: string; code: string; message: string }[]

  it("no deja enviar si las cantidades no coinciden y lo dice en el campo de los resultados", async () => {
    linkedLists()
    values = new Map([
      [OBJECTIVES.id, listDoc("objetivos_especificos", "objetivos", ["Uno", "Dos", "Tres"])],
      [RESULTS.id, listDoc("resultados_aprendizaje", "resultados", ["A", "", "B"])],
    ])
    expect(await issues()).toEqual([
      { field_id: RESULTS.id, code: "cantidad_distinta", severity: "error", message: "Hay 2 resultados de aprendizaje y 3 objetivos específicos; deben ser la misma cantidad." },
    ])
  })

  it("acepta la misma cantidad de entradas escritas", async () => {
    linkedLists()
    values = new Map([
      [OBJECTIVES.id, listDoc("objetivos_especificos", "objetivos", ["Uno", " ", "Dos"])],
      [RESULTS.id, listDoc("resultados_aprendizaje", "resultados", ["A", "B"])],
    ])
    expect(await issues()).toEqual([])
  })

  it("con una de las listas vacía solo pide llenarla", async () => {
    linkedLists()
    values = new Map([
      [OBJECTIVES.id, listDoc("objetivos_especificos", "objetivos", ["Uno", "Dos"])],
      [RESULTS.id, listDoc("resultados_aprendizaje", "resultados", [" "])],
    ])
    expect((await issues()).map((issue) => [issue.field_id, issue.code])).toEqual([[RESULTS.id, "campo_obligatorio_faltante"]])
  })

  it("no compara con un campo que el sílabo no tiene", async () => {
    linkedLists(false)
    values = new Map([[RESULTS.id, listDoc("resultados_aprendizaje", "resultados", ["A", "B"])]])
    expect(await issues()).toEqual([])
  })
})
