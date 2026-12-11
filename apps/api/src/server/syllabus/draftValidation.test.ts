// @vitest-environment node
import { answerDocuments } from "@silabos/shared/lib/formDocuments"
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { FORMATION_CONTENT, FORMATION_FIELD_ID, goldenTemplate, withFormation, type FakeTemplateWorld } from "../configuration/testing"
import type { PhpRecord } from "../configuration/phpValues"
import type { DraftSyllabus } from "./draftField"
import { formTemplate, storedForm } from "../configuration/formTemplate"
import { templateFields, type SyllabusTemplate, type TemplateField } from "../configuration/templatePresentation"
import { officialDefinition } from "../configuration/officialTemplate"
import { DELIVERY_DATE_MISSING, validateDraft, type DraftValidationDeps } from "./draftValidation"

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
let fields: TemplateField[]
let committed: boolean
let deliveryDate: string | null
let wordVariables: Set<string>

const template = goldenTemplate()
const all = template.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields.map((field) => ({ field, section }))))
const pick = (key: string): TemplateField => {
  const { field, section } = all.find((item) => item.field.key === key)!
  return { ...field, label: field.label.trim() || section.title.trim() }
}
const METHODS = pick("metodologia")
const TECHNIQUES = pick("tecnicas_ensenanza")
const ETHICS = pick("conducta_etica")
const doc = (text: string): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

let subject: PhpRecord

function shownTemplate(): SyllabusTemplate {
  const template = templates.template!
  const blocks = fields.map((field) => ({ id: field.id, key: field.key, title: field.label, position: 1, fields: [field] }))
  return { ...template, sections: [{ ...template.sections[0]!, blocks }] }
}

function deps(): DraftValidationDeps {
  return {
    bridge: fakeDeps(world),
    today: () => "2027-01-15",
    store: {
      syllabus: async (id) => (facts !== null && facts.id === id.toLowerCase() ? facts : null),
      transaction: async (work) => {
        const result = await work({
          lockSyllabus: async () => locked,
          templateStore: { template: async () => shownTemplate() },
          values: async () => values,
          deliveryDate: async () => deliveryDate,
          wordVariables: async () => wordVariables,
          identification: async () => ({ context: { subject }, parallelCode: "A", parallelShift: null, teachers: [], formation: null, campus: null, corequisites: null }),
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
  subject = { name: "Redes" }
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "docente", careerId: CAREER })],
  }
  templates = { template: goldenTemplate() }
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
  wordVariables = new Set(["fecha_entrega"])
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
          { field_id: METHODS.id, code: "campo_obligatorio_faltante", severity: "error", message: `«${METHODS.label}» está vacío. Complételo antes de enviar.` },
          { field_id: TECHNIQUES.id, code: "campo_obligatorio_faltante", severity: "error", message: `«${TECHNIQUES.label}» está vacío. Complételo antes de enviar.` },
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

  it("si el documento de Word no imprime la fecha de entrega, no la pide", async () => {
    values = new Map([
      [METHODS.id, doc("Aprendizaje basado en problemas")],
      [TECHNIQUES.id, doc("Debate")],
    ])
    deliveryDate = null
    wordVariables = new Set(["fecha_revision"])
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
    const formation: TemplateField = { id: FORMATION_FIELD_ID, blockId: "b", key: "formacion_docente", responsible: "carrera", content: FORMATION_CONTENT, label: "Formación y experiencia académica-investigativa" }
    fields = [METHODS, TECHNIQUES, formation]
    values = new Map([
      [METHODS.id, doc("Aprendizaje basado en problemas")],
      [TECHNIQUES.id, doc("Debate")],
    ])
    expect((await validate()).json!.validation.results).toEqual([
      { field_id: FORMATION_FIELD_ID, code: "campo_obligatorio_faltante", severity: "error", message: "«Formación y experiencia académica-investigativa» está vacío. Complételo antes de enviar." },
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

  it("answers Laravel's model 404 for unknown syllabi and validates only the questions of the form", async () => {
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
      { field_id: IDENTIFICATION.id, code: "campo_obligatorio_faltante", severity: "error", message: "«Estudiantes con discapacidad» está vacío. Complételo antes de enviar." },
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

  function teacherOnlySpace(attrs: PhpRecord) {
    const lone = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", ...attrs } }] }] }
    const target = templateFields(templates.template!).find((field) => field.id === ETHICS.id)!
    Object.assign(target, { responsible: "carrera", content: lone })
    templates.template!.definition = { ...templates.template!.definition, teacher_fields: [target.key] }
    fields = [{ ...ETHICS, responsible: "carrera", content: lone }]
  }

  it("deja vacío un «Texto libre» con formato y opcional", async () => {
    teacherOnlySpace({ format: true, required: false })
    expect(await codes()).toEqual([])
  })

  it.each([
    ["con formato", { format: true }],
    ["sin formato", { format: false }],
    ["de una plantilla anterior", {}],
  ])("pide llenar un «Texto libre» obligatorio %s", async (_name, attrs) => {
    teacherOnlySpace(attrs)
    expect(await codes()).toEqual(["campo_obligatorio_faltante"])
  })

  const written = (...lines: string[]): PhpRecord => ({ type: "doc", content: lines.map((text) => ({ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text }] })) })

  it.each([
    ["apagando «Con formato»", { format: false }],
    ["apagando «Obligatoria» en una plantilla anterior", { required: false }],
  ])("acepta en el cuadro lo que escribió con formato, %s", async (_name, attrs) => {
    teacherOnlySpace(attrs)
    values = new Map([[ETHICS.id, written("Uno", "Dos")]])
    expect(await codes()).toEqual([])
  })

  function teacherOnlyAnswer(attrs: PhpRecord) {
    const lone = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Fecha: " }, { type: "response", attrs: { options: [], ...attrs } }] }] }
    const target = templateFields(templates.template!).find((field) => field.id === ETHICS.id)!
    Object.assign(target, { responsible: "carrera", content: lone })
    templates.template!.definition = { ...templates.template!.definition, teacher_fields: [target.key] }
    fields = [{ ...ETHICS, responsible: "carrera", content: lone }]
    return (value: unknown) => ({ ...lone, content: [{ ...lone.content[0], content: [lone.content[0].content[0], { type: "response", attrs: { options: [], ...attrs, value } }] }] })
  }

  it.each([
    ["una fecha", { kind: "fecha", value: "" }, "2026-12-09"],
    ["una hora", { kind: "hora", value: "" }, "08:00"],
    ["una escala", { kind: "escala", value: null }, 3],
  ])("pide %s obligatoria sin contestar y la acepta contestada", async (_name, attrs, answer) => {
    const answered = teacherOnlyAnswer(attrs)
    expect(await codes()).toEqual(["campo_obligatorio_faltante"])
    values = new Map([[ETHICS.id, answered(answer)]])
    expect(await codes()).toEqual([])
  })

  it("deja vacía una fecha opcional", async () => {
    teacherOnlyAnswer({ kind: "fecha", value: "", required: false })
    expect(await codes()).toEqual([])
  })

  it("una respuesta corta con saltos de línea y un número fuera de la regla no dejan enviar", async () => {
    const short = teacherOnlyAnswer({ kind: "texto", value: "", singleLine: true })
    values = new Map([[ETHICS.id, short("Uno\nDos")]])
    expect(((await validate()).json!.validation.results as { code: string; message: string }[]).map((issue) => [issue.code, issue.message])).toEqual([
      ["respuesta_fuera_de_limite", "«Conducta y comportamiento ético»: Escriba la respuesta en una sola línea."],
    ])
    const number = teacherOnlyAnswer({ kind: "numero", value: null })
    values = new Map()
    expect(await codes()).toEqual(["campo_obligatorio_faltante"])
    values = new Map([[ETHICS.id, number(12.5)]])
    expect(await codes()).toContain("respuesta_fuera_de_limite")
    values = new Map([[ETHICS.id, number(1200)]])
    expect(await codes()).toEqual([])
  })

  it("varias respuestas con menos de las pedidas no dejan enviar, y sin ninguna se pide contestarla", async () => {
    const entries = teacherOnlyAnswer({ kind: "lista", value: [], minEntries: 2 })
    expect(await codes()).toEqual(["campo_obligatorio_faltante"])
    values = new Map([[ETHICS.id, entries(["Uno"])]])
    expect(((await validate()).json!.validation.results as { code: string; message: string }[]).map((issue) => [issue.code, issue.message])).toEqual([
      ["respuesta_fuera_de_limite", "«Conducta y comportamiento ético»: Escriba al menos 2 respuestas."],
    ])
    values = new Map([[ETHICS.id, entries(["Uno", "Dos"])]])
    expect(await codes()).toEqual([])
  })

  it("una «Tabla» cuyas sumas no llegan a las horas de la asignatura no deja enviar", async () => {
    const cell = (node: PhpRecord): PhpRecord => ({ type: "tableCell", content: [{ type: "paragraph", content: [node] }] })
    const hours = (id: string): PhpRecord => cell({ type: "response", attrs: { kind: "numero", options: [], value: null, id, decimals: true, required: false } })
    const sum = (goal: string): PhpRecord => cell({ type: "auto", attrs: { kind: "suma", goal } })
    const table: PhpRecord = {
      type: "table",
      attrs: { repeat: { id: "tabla" } },
      content: [
        { type: "tableRow", content: [cell({ type: "text", text: "ACD" }), cell({ type: "text", text: "APE" })] },
        { type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [hours("acd"), hours("ape")] },
        { type: "tableRow", content: [sum("horas_docencia"), sum("horas_practicas")] },
      ],
    }
    const answered = teacherOnlyAnswer({ kind: "tabla", value: {}, table })
    const issues = async () => ((await validate()).json!.validation.results as { code: string; message: string }[]).map((issue) => [issue.code, issue.message])
    subject = { name: "Redes", hours_ac: "48.00", hours_pae: "0.00" }
    expect(await issues()).toEqual([["campo_obligatorio_faltante", "«Conducta y comportamiento ético» está vacío. Complételo antes de enviar."]])
    values = new Map([[ETHICS.id, answered({ tabla: [{ fila: [{ acd: 20.5 }, { acd: 10 }] }, { fila: [{ acd: 10 }] }] })]])
    expect(await issues()).toEqual([["horas_no_coinciden", "«Conducta y comportamiento ético»: las horas no son las de la asignatura: ACD 40,5 de 48."]])
    values = new Map([[ETHICS.id, answered({ tabla: [{ fila: [{ acd: 20.5 }, { acd: 17.5 }] }, { fila: [{ acd: 10 }] }] })]])
    expect(await issues()).toEqual([])
    subject = { name: "Redes" }
    values = new Map([[ETHICS.id, answered({ tabla: [{ fila: [{ acd: 1 }] }] })]])
    expect(await issues()).toEqual([])
  })

  it("un texto llevado al cuadro que pasa de 3000 caracteres se conserva y se pide acortarlo al enviar", async () => {
    teacherOnlySpace({ format: false })
    values = new Map([[ETHICS.id, written("x".repeat(3500))]])
    expect(await codes()).toEqual(["respuesta_fuera_de_limite"])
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
      ...(withObjectives ? [{ ...OBJECTIVES, label: "Objetivos específicos", content: contents[OBJECTIVES.id]! }] : []),
      { ...RESULTS, label: "Resultados de aprendizaje", content: contents[RESULTS.id]! },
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

describe("validar el formulario de la plantilla", () => {
  const question = (clave: string, rest: Record<string, unknown>) => ({ clave, nombre: clave, obligatoria: true, ia_puede_leer: false, ...rest })
  const FORM = storedForm({
    secciones: [
      { clave: "datos", titulo: "Datos", preguntas: [question("tema", { tipo: "corta" }), question("resumen", { tipo: "parrafo" }), question("nota", { tipo: "parrafo", obligatoria: false }), question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Verde claro"] } })] },
      { clave: "cierre", titulo: "Cierre", preguntas: [question("temas", { tipo: "lista", ajustes: { minimo: 2 } })] },
    ],
  })
  const answer = (answers: Record<string, unknown>) => {
    templates.template = formTemplate(goldenTemplate(), FORM)
    fields = templateFields(templates.template)
    values = answerDocuments(FORM, answers)
  }
  const results = async () => ((await validate()).json!.validation.results as { field_id: string; code: string }[]).map((issue) => [issue.field_id, issue.code])

  it("señala por su clave cada pregunta obligatoria sin contestar", async () => {
    answer({})
    expect(await results()).toEqual([
      ["tema", "campo_obligatorio_faltante"],
      ["resumen", "campo_obligatorio_faltante"],
      ["color", "campo_obligatorio_faltante"],
      ["temas", "campo_obligatorio_faltante"],
    ])
  })

  it("acepta el formulario contestado, aunque falte un párrafo opcional", async () => {
    answer({ tema: "Redes", resumen: doc("Un curso"), color: "Verde claro", temas: ["Uno", "Dos"] })
    expect(await results()).toEqual([])
  })

  it("no pide lo que decide un dato del sistema ni lo que ese dato no muestra", async () => {
    const segun = { dato: "dato_que_no_hay", regla: "existe" }
    const form = storedForm({ secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("practicas", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"], segun } }), question("con", { tipo: "corta", mostrar_si: { pregunta: "practicas", opciones: ["Sí"] } }), question("sin", { tipo: "corta", mostrar_si: { pregunta: "practicas", opciones: ["No"] } })] }] })
    templates.template = formTemplate(goldenTemplate(), form)
    fields = templateFields(templates.template)
    values = answerDocuments(form, {})
    expect(await results()).toEqual([["sin", "campo_obligatorio_faltante"]])
  })

  it("pide las respuestas que faltan en una lista con mínimo", async () => {
    answer({ tema: "Redes", resumen: doc("Un curso"), color: "Rojo", temas: ["Uno"] })
    expect(await results()).toEqual([["temas", "respuesta_fuera_de_limite"]])
  })
})
