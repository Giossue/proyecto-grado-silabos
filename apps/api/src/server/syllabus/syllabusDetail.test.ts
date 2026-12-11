// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { answerDocuments } from "@silabos/shared/lib/formDocuments"
import { formTemplate, storedForm } from "../configuration/formTemplate"
import { fakeTemplateStore, fieldId, goldenTemplate, type FakeTemplateWorld } from "../configuration/testing"
import { normalizeFieldDocument, withoutOwnOptionsDocument } from "../configuration/templateRuntime"
import { phpShape, type PhpRecord } from "../configuration/phpValues"
import { presentDefinition, resolveVariables, syllabusSectionPayload } from "../configuration/templatePresentation"
import { profileTemplates } from "../configuration/subjectProfileFields"
import { identificationOf } from "./identificationCard"
import { teacherSyllabusDetail, type CopySource, type DetailRevision, type DetailSyllabus, type ReviewComment, type SyllabusDetailStore } from "./syllabusDetail"
import type { SignatureRecord } from "./snapshotDocuments"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":""}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const SOURCE = "50000000-0000-4000-8000-000000000002"
const REVISION = "70000000-0000-4000-8000-000000000001"
const FACULTY = "f0000000-0000-4000-8000-000000000001"

let root: string
let world: FakeWorld
let templateWorld: FakeTemplateWorld
let syllabus: DetailSyllabus | null
let revisions: DetailRevision[]
let snapshots: Map<string, unknown>
let comments: ReviewComment[]
let signatures: SignatureRecord[]
let sources: CopySource[]
let values: Map<string, unknown>
let wordVariables: Set<string>
let optionBank: Map<string, Array<{ id: string; options: string[]; targets: string[] }>>
let today: string

const identificationSource = () => ({
  context: { career: { name: "Software", faculty: "Ciencias", faculty_id: FACULTY }, subject: { name: "Biología", code: "C2" } },
  parallelCode: "A",
  parallelShift: "Matutina",
  teachers: [{ name: "Ana Pérez", email: "ana@ueb.edu.ec" }],
  formation: null,
  campus: null,
  corequisites: null,
})

const store = (): SyllabusDetailStore => ({
  syllabus: async (id) => (syllabus !== null && syllabus.id === id.toLowerCase() ? syllabus : null),
  teachers: async () => ["Ana Pérez", "Ana Pérez"],
  values: async () => values,
  wordVariables: async () => wordVariables,
  revisions: async () => revisions,
  revisionSnapshot: async (id) => snapshots.get(id) ?? null,
  signedFacts: async () => ({ coordination: null, verification: null }),
  reviewComments: async (_id, stage) => comments.filter((comment) => stage === null || comment.stage === stage),
  signatures: async () => signatures,
  copySources: async () => sources,
  identification: async () => identificationSource(),
  optionBank: async (careerId) => optionBank.get(careerId) ?? [],
})

const deps = () => ({
  bridge: fakeDeps(world),
  store: store(),
  templates: fakeTemplateStore(templateWorld),
  logos: { faculty: async () => null },
  today: () => today,
})

const draft = (overrides: Partial<DetailSyllabus> = {}): DetailSyllabus => ({
  id: SYLLABUS,
  state: "borrador",
  careerId: CAREER,
  convocationState: "abierto",
  processState: "abierto",
  dueOn: "2026-12-01",
  currentTeacher: true,
  writtenByUser: true,
  hasLibrarySubmission: false,
  subjectId: "a0000000-0000-4000-8000-000000000001",
  convocationId: "b0000000-0000-4000-8000-000000000001",
  subject: "Biología",
  code: "C2",
  parallel: "A",
  career: "Software",
  period: "2026-2",
  startedAt: "2026-11-20T14:00:00+00:00",
  savedAt: "2026-11-21T15:00:00+00:00",
  version: 3,
  context: identificationSource().context,
  ...overrides,
})

const revision = (overrides: Partial<DetailRevision> = {}): DetailRevision => ({
  id: REVISION,
  number: 1,
  submittedAt: 1795000000,
  submittedBy: "Ana Pérez",
  approval: null,
  verified: false,
  versionOrigin: 3,
  correctionRequested: false,
  fingerprint: "f".repeat(64),
  ...overrides,
})

async function show(id = SYLLABUS) {
  const response = await teacherSyllabusDetail(apiRequest(`/api/v1/teacher/syllabi/${id}`, { cookie }), id, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as { syllabus: Record<string, unknown> }) : null }
}

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "silabos-detail-"))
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
    sessions: new Map([[golden.sessionId, { id: golden.sessionId, userId: golden.userId, payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ careerId: CAREER })],
  }
  templateWorld = { template: goldenTemplate() }
  syllabus = draft()
  revisions = []
  snapshots = new Map()
  comments = []
  signatures = []
  sources = [{ id: SOURCE, parallel: "B", state: "borrador" }]
  values = new Map()
  wordVariables = new Set()
  optionBank = new Map()
  today = "2026-11-23"
})

describe("GET teacher/syllabi/{syllabus}", () => {
  it("names the malla of the subject recorded when the syllabus was generated", async () => {
    syllabus = draft({ context: { ...identificationSource().context, curriculum: { id: "m-1", name: "Malla SW-8", cycle_count: 4 } } })
    expect((await show()).json!.syllabus.malla_name).toBe("Malla SW-8")
  })

  it("still shows a syllabus generated before mallas existed, without a malla", async () => {
    const { status, json } = await show()
    expect(status).toBe(200)
    expect(json!.syllabus.malla_name).toBeNull()
    expect(json!.syllabus).toMatchObject({ subject: "Biología", code: "C2" })
  })

  it("shows an editable draft built from the institutional template, the stored answers and the logo addresses", async () => {
    const template = goldenTemplate()
    const definition = template.definition!
    const answered = template.sections[0].blocks[0].fields[0]
    values = new Map([[answered.id, { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Respuesta" }] }] }]])
    const { status, json } = await show()
    expect(status).toBe(200)
    const identification = identificationOf(identificationSource())
    const payload = json!.syllabus
    expect(Object.keys(payload)).toEqual([
      "id", "subject", "code", "convocation", "period", "malla_name", "state", "iniciado_en", "version_bloqueo", "guardado_en", "fecha_entrega", "fecha_entrega_seccion", "editable", "edit_block_reason",
      "edit_blocked_by_convocation", "parallels", "copy_sources", "teachers", "approved_revision_id", "presentation", "template_variables", "definition",
      "sections", "revisions", "review_stage", "review_comments", "signatures", "teacher_signature_required", "unchanged_since_correction", "option_bank",
    ])
    expect(payload).toMatchObject({
      id: SYLLABUS,
      subject: "Biología",
      code: "C2",
      convocation: "Software · 2026-2",
      period: "2026-2",
      state: "borrador",
      iniciado_en: "2026-11-20T14:00:00+00:00",
      version_bloqueo: 3,
      guardado_en: "2026-11-21T15:00:00+00:00",
      editable: true,
      edit_block_reason: null,
      edit_blocked_by_convocation: false,
      parallels: ["A"],
      copy_sources: [{ id: SOURCE, parallel: "B", state: "borrador" }],
      teachers: ["Ana Pérez"],
      approved_revision_id: null,
      revisions: [],
      review_stage: null,
      review_comments: [],
      signatures: [],
      teacher_signature_required: true,
      unchanged_since_correction: false,
      option_bank: [],
    })
    const presentation = payload.presentation as PhpRecord
    expect(Object.keys(presentation)).toEqual(["document", "appearance", "title", "logos"])
    expect(presentation.document).toEqual(phpShape(definition.document))
    expect(presentation.title).toBe("PROGRAMA DE ASIGNATURA (SÍLABO)")
    expect(presentation.logos).toEqual({ institution: "http://localhost:3000/logos/institucion?v=0", faculty: "http://localhost:3000/images/silabo/facultad.jpeg?v=0" })
    expect((payload.presentation as PhpRecord).appearance).toMatchObject({ font_family: "Arial", margin_cm: 1.5, accent_color: "#2F5496", title_alignment: "center" })
    expect(payload.template_variables).toEqual(phpShape(resolveVariables(definition, { identification })))
    expect(payload.definition).toEqual(phpShape(presentDefinition(definition)))
    const setups = profileTemplates({ template, definition })
    const expected = template.sections.map((section) =>
      syllabusSectionPayload(section, (field) => values.get(field.id) ?? null, { identification }, definition, setups),
    )
    expect(payload.sections).toEqual(JSON.parse(JSON.stringify(phpShape(expected))))
  })

  it("carries the template's help of a field to the teacher's form and nothing on the fields without help", async () => {
    const fields = templateWorld.template!.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields))
    const [helped, plain] = [fields[0]!, fields[1]!]
    templateWorld.template!.definition!.field_help = { [helped.key]: "Si la asignatura no tiene correquisitos, escriba «Ninguno»." }
    const shown = ((await show()).json!.syllabus.sections as PhpRecord[]).flatMap((section) => section.fields as PhpRecord[])
    expect(shown.find((field) => field.key === helped.key)!.help).toBe("Si la asignatura no tiene correquisitos, escriba «Ninguno».")
    expect(shown.find((field) => field.key === plain.key)).not.toHaveProperty("help")
  })

  it("brings the option bank of the syllabus' career, not of another one", async () => {
    const own = [
      { id: "0a000000-0000-4000-8000-000000000001", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades_blandas", "unidades/unidades.semanas.contenidos"] },
      { id: "0a000000-0000-4000-8000-000000000002", options: ["Clase invertida"], targets: ["metodologia"] },
    ]
    optionBank = new Map([
      [CAREER, own],
      ["c0000000-0000-4000-8000-000000000009", [{ id: "0a000000-0000-4000-8000-000000000009", options: ["Otra"], targets: ["metodologia"] }]],
    ])
    const { status, json } = await show()
    expect(status).toBe(200)
    expect(json!.syllabus.option_bank).toEqual(own)
  })

  it("forbids a teacher of another career", async () => {
    world.assignments = [makeAssignment({ careerId: "c0000000-0000-4000-8000-000000000009" })]
    expect(await show()).toMatchObject({ status: 403, text: FORBIDDEN })
  })

  it("forbids a teacher who neither teaches nor wrote the syllabus", async () => {
    syllabus = draft({ currentTeacher: false, writtenByUser: false })
    expect(await show()).toMatchObject({ status: 403, text: FORBIDDEN })
  })

  it("lets the career coordinator read it without editing or copy sources", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    const { status, json } = await show()
    expect(status).toBe(200)
    expect(json!.syllabus).toMatchObject({ editable: false, edit_block_reason: "No tiene una asignación vigente para editar este sílabo.", edit_blocked_by_convocation: false, copy_sources: [] })
  })

  it.each([
    [{ processState: "pausado" }, "El proceso de sílabos está en pausa. Podrá seguir editando cuando se reanude.", true],
    [{ convocationState: "cerrado" }, "El proceso de sílabos está cerrado: el sílabo queda solo para consulta.", true],
    [{ dueOn: "2026-11-22" }, "El plazo de entrega venció. Pida una prórroga a Administración.", true],
  ])("explains why the convocation blocks editing (%o)", async (overrides, reason, byConvocation) => {
    syllabus = draft(overrides)
    const { status, json } = await show()
    expect(status).toBe(200)
    expect(json!.syllabus).toMatchObject({ editable: false, edit_block_reason: reason, edit_blocked_by_convocation: byConvocation, copy_sources: [] })
  })

  it("keeps an unstarted syllabus editable through the start ability", async () => {
    syllabus = draft({ state: "sin_iniciar", startedAt: null, savedAt: null, version: 0 })
    const { json } = await show()
    expect(json!.syllabus).toMatchObject({ state: "sin_iniciar", editable: true, iniciado_en: null, guardado_en: null, copy_sources: [{ id: SOURCE, parallel: "B", state: "borrador" }] })
  })

  it("reports a correction that the teacher has not touched yet with the coordination comments", async () => {
    syllabus = draft({ state: "correccion_solicitada", version: 5 })
    revisions = [revision({ correctionRequested: true, versionOrigin: 3 })]
    comments = [{ stage: "coordinacion", comment: "Ajuste la bibliografía.", commented_at: "2026-11-22T10:00:00+00:00", commented_by: "Coordinadora", revision_number: 1 }]
    const { json } = await show()
    expect(json!.syllabus).toMatchObject({
      state: "correccion_solicitada",
      revisions: [{ id: REVISION, number: 1, submitted_at: "2026-11-18T11:06:40+00:00", submitted_by: "Ana Pérez", approved_at: null }],
      review_stage: null,
      review_comments: comments,
      unchanged_since_correction: true,
      copy_sources: [],
    })
    syllabus = draft({ state: "correccion_solicitada", version: 6 })
    expect((await show()).json!.syllabus.unchanged_since_correction).toBe(false)
  })

  it("marks each anchored coordination comment as changed only when its field differs from the sent revision", async () => {
    const definition = goldenTemplate().definition!
    const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
    const sent = (value: string) => withoutOwnOptionsDocument(normalizeFieldDocument(text(value), definition))
    syllabus = draft({ state: "correccion_solicitada", version: 6 })
    revisions = [revision({ correctionRequested: true, versionOrigin: 3 })]
    snapshots = new Map([
      [
        REVISION,
        {
          sections: [
            { key: "descripcion", title: "Descripción", fields: [{ key: "descripcion", label: "Descripción", quien_llena: "carrera", document: sent("Curso de biología") }] },
            { key: "objetivos", title: "Objetivos", fields: [{ key: "objetivo_general", label: "Objetivo general", quien_llena: "carrera", document: sent("Formar profesionales") }] },
          ],
        },
      ],
    ])
    values = new Map([
      [fieldId(1), text("Curso de biología celular")],
      [fieldId(2), text("Formar profesionales")],
    ])
    const anchored = (field_key: string, section_key: string, label: string) => ({ section_key, field_key, label, part: null, quote: null, text: "Revise esta parte." })
    comments = [
      {
        stage: "coordinacion",
        comment: "Descripción: Revise esta parte.\nObjetivo general: Revise esta parte.",
        commented_at: "2026-11-22T10:00:00+00:00",
        commented_by: "Coordinadora",
        revision_number: 1,
        field_comments: [anchored("descripcion", "descripcion", "Descripción"), anchored("objetivo_general", "objetivos", "Objetivo general")],
      },
    ]
    const { json } = await show()
    expect((json!.syllabus.review_comments as ReviewComment[])[0].field_comments).toEqual([
      { ...anchored("descripcion", "descripcion", "Descripción"), changed: true },
      { ...anchored("objetivo_general", "objetivos", "Objetivo general"), changed: false },
    ])
  })

  it("tells the teacher where the sent syllabus is: coordination, then the library, then their final signature", async () => {
    syllabus = draft({ state: "en_revision", version: 4 })
    const approval = { approver: "Coordinadora", at: 1795000100 }
    const stages = []
    for (const latest of [revision(), revision({ approval, finalTeacherSignature: true }), revision({ approval, verified: true, finalTeacherSignature: true })]) {
      revisions = [latest]
      stages.push((await show()).json!.syllabus.review_stage)
    }
    expect(stages).toEqual(["coordinacion", "biblioteca", "docente"])
  })

  it("shows the sent revision frozen with its signature variables while it is under review", async () => {
    syllabus = draft({ state: "en_revision", version: 4 })
    revisions = [revision({ verified: true })]
    const template = goldenTemplate()
    const field = template.sections[0].blocks[0].fields[0]
    snapshots.set(REVISION, {
      identification: identificationOf(identificationSource()),
      template_definition: template.definition,
      sections: [{ key: "datos", title: "Datos", fields: [{ definition_id: field.id, key: field.key, label: field.label, quien_llena: "carrera", document: { type: "doc", content: [{ type: "paragraph" }] } }] }],
    })
    signatures = [{ role: "docente", name: "Ana Pérez", signedAt: 1795000000, certificateName: "ANA PEREZ", serial: "123", issuer: "CN=Entidad, O=UEB" }]
    const { status, json } = await show()
    expect(status).toBe(200)
    const payload = json!.syllabus
    expect(payload).toMatchObject({
      state: "en_revision",
      editable: false,
      edit_block_reason: "El sílabo no admite cambios en su estado actual.",
      review_stage: "coordinacion",
      signatures: [{ role: "docente", name: "Ana Pérez", signed_at: "2026-11-18T11:06:40+00:00" }],
      teacher_signature_required: false,
      sections: [
        {
          id: "datos",
          key: "datos",
          title: "Datos",
          orientation: "portrait",
          fields: [{ id: field.id, definition_id: field.id, key: field.key, label: field.label, quien_llena: "carrera", teacher_editable: false, required: false }],
        },
      ],
    })
    const variables = payload.template_variables as Record<string, string>
    expect(variables.fecha_entrega).toBe("18-11-2026")
    expect(variables.firma_docente).toBe("\n\nFirmado electrónicamente por ANA PEREZ · Docente · 18-11-2026 06:06 · certificado N.º 123 · Entidad")
    expect(variables.nombre_coordinador).toBeUndefined()
  })

  it("shows a legacy snapshot with the official template", async () => {
    syllabus = draft({ state: "en_revision" })
    revisions = [revision()]
    snapshots.set(REVISION, { sections: [] })
    const legacy = await show()
    expect(legacy.status).toBe(200)
    expect(legacy.json?.syllabus.sections).toEqual([])
  })

  describe("a draft of the form", () => {
    const question = (clave: string, rest: Record<string, unknown>) => ({ clave, nombre: clave.toUpperCase(), obligatoria: true, ia_puede_leer: false, ...rest })
    const FORM = storedForm({
      secciones: [
        { clave: "datos", titulo: "Datos", preguntas: [question("tema", { tipo: "corta", ayuda: "Una línea" }), question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Verde claro"] } })] },
        { clave: "cierre", titulo: "Cierre", preguntas: [question("resumen", { tipo: "parrafo" }), question("nota", { tipo: "parrafo", obligatoria: false })] },
      ],
    })
    const written = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Un curso" }] }] }
    const answered = (answers: Record<string, unknown>) => {
      values = answerDocuments(FORM, answers)
    }
    const response = (attrs: Record<string, unknown>) => ({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "response", attrs }] }] })
    const blank = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" } }] }
    const sectionsOf = async () => (await show()).json!.syllabus.sections as { id: string; fields: Record<string, unknown>[] }[]

    beforeEach(() => {
      templateWorld = { template: formTemplate(goldenTemplate(), FORM) }
    })

    it("names sections and questions by their key, with the help, the blank question and the answer", async () => {
      answered({ color: "Verde claro", resumen: written })
      const sections = await sectionsOf()
      expect(sections.map((section) => [section.id, section.fields.map((field) => [field.id, field.key, field.label, field.required])])).toEqual([
        ["datos", [["tema", "tema", "TEMA", true], ["color", "color", "COLOR", true]]],
        ["cierre", [["resumen", "resumen", "RESUMEN", true], ["nota", "nota", "NOTA", false]]],
      ])
      const [tema, color, resumen, nota] = sections.flatMap((section) => section.fields)
      const options = [{ const: "Rojo", title: "Rojo" }, { const: "Verde claro", title: "Verde claro" }]
      expect(tema).toMatchObject({ help: "Una línea", teacher_editable: true, quien_llena: "docente", value: null, template: response({ kind: "texto", options: [], value: "", singleLine: true }) })
      expect(color).toMatchObject({ value: response({ kind: "una", options, value: "Verde claro" }), template: response({ kind: "una", options, value: null }) })
      expect(resumen).toMatchObject({ value: written, template: blank })
      expect(nota).toMatchObject({ value: null, template: blank })
    })

    it("asks for the delivery date in the last section only when the Word document prints it", async () => {
      expect((await show()).json!.syllabus.fecha_entrega_seccion).toBeNull()
      wordVariables = new Set(["fecha_entrega"])
      expect((await show()).json!.syllabus.fecha_entrega_seccion).toBe("cierre")
    })

    it("shows what a system datum decides: never the question, and a table with only text to read", async () => {
      const cuadricula = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "2.5 PUNTOS" }] }] }] }] }
      const under = (clave: string, opcion: string, rest: Record<string, unknown>) => question(clave, { ...rest, mostrar_si: { pregunta: "practicas", opciones: [opcion] } })
      const fields = async (valor: string) => {
        const form = storedForm({
          secciones: [{ clave: "evaluacion", titulo: "Evaluación", preguntas: [question("practicas", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"], segun: { dato: "materia", regla: "igual", valor } } }), under("con", "Sí", { tipo: "tabla", ajustes: { cuadricula } }), under("sin", "No", { tipo: "corta" })] }],
        })
        const golden = goldenTemplate()
        const definition = { ...golden.definition, variables: { ...golden.definition.variables, materia: { source: "identification.subject" } } }
        templateWorld = { template: formTemplate({ ...golden, definition }, form) }
        return (await sectionsOf()).flatMap((section) => section.fields)
      }
      const subject = String((identificationSource().context as { subject: { name: string } }).subject.name)
      const [con, ...others] = await fields(subject)
      expect(con).toMatchObject({ key: "con", teacher_editable: false, required: false })
      expect(con).not.toHaveProperty("show_if")
      expect(JSON.stringify(con!.document)).toContain("2.5 PUNTOS")
      expect(others).toEqual([])
      expect((await fields("Otra")).map(({ key, teacher_editable, required }) => [key, teacher_editable, required])).toEqual([["sin", true, true]])
    })

    it("shows a syllabus closed without sending as a read only form, with each blank question taken from what was frozen", async () => {
      answered({ color: "Rojo" })
      const frozen = { sections: [{ key: "datos", title: "Datos", fields: [{ definition_id: "color", key: "color", label: "COLOR", quien_llena: "docente", document: values.get("color") }, { definition_id: "resumen", key: "resumen", label: "RESUMEN", quien_llena: "docente", document: written }] }] }
      syllabus = draft({ convocationState: "cerrado", context: { ...identificationSource().context, closed_document: frozen } })
      const [color, resumen] = (await sectionsOf())[0]!.fields
      expect(color).toMatchObject({ id: "color", teacher_editable: true, required: true, value: values.get("color"), template: { content: [{ content: [{ attrs: { kind: "una", value: null } }] }] } })
      expect(resumen).toMatchObject({ id: "resumen", value: written })
      expect(resumen).not.toHaveProperty("template")
    })
  })

  it("answers Laravel's model 404 for unknown syllabi", async () => {
    syllabus = null
    expect(await show()).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect(await show("no-es-uuid")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})
