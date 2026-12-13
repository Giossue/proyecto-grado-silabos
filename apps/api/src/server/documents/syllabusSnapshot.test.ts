// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import golden from "./__fixtures__/laravel-documents-golden.json"
import { formTemplate, storedForm } from "../configuration/formTemplate"
import type { PhpRecord } from "../configuration/phpValues"
import { goldenTemplate } from "../configuration/testing"
import { canonicalHash, canonicalJson } from "./canonicalJson"
import { buildSyllabusSnapshot, SNAPSHOT_VERSION, visibleSections, type SnapshotSource } from "./syllabusSnapshot"
import { presentSnapshot } from "../syllabus/snapshotDocuments"

const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const FACULTY = "f0000000-0000-4000-8000-000000000001"

let root: string
let answers: Record<string, unknown>

const question = (clave: string, nombre: string, rest: Record<string, unknown>) => ({ clave, nombre, obligatoria: true, ...rest })
const FORM = {
  secciones: [
    {
      clave: "identificacion",
      titulo: "Identificación",
      preguntas: [question("nombre_campus", "Campus", { tipo: "desplegable", ajustes: { opciones: ["Matriz", "Laguacoto"] } }), question("formacion_docente", "Formación", { tipo: "parrafo" })],
    },
    { clave: "contenidos", titulo: "Contenidos", preguntas: [question("temas", "Temas", { tipo: "lista" }), question("nota", "Nota", { tipo: "corta", obligatoria: false })] },
  ],
}
const template = () => formTemplate(goldenTemplate(), storedForm(FORM))
const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })

const source = (): SnapshotSource => ({
  template: async () => template(),
  templateForm: async () => FORM,
  storedAnswers: async () => answers,
  identification: async () => ({
    context: { career: { name: "Software", faculty: "Ciencias", faculty_id: FACULTY }, subject: { name: "Biología", code: "C2" } },
    parallelCode: "A",
    parallelShift: "matutina",
    teachers: [{ name: "Ana Pérez", email: "ana@ueb.edu.ec" }],
    formation: "Magíster",
    campus: "Matriz",
    corequisites: null,
  }),
  logos: { faculty: async () => null },
})

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "silabos-snapshot-"))
  process.env.STORAGE_PATH = path.join(root, "storage", "app")
  process.env.PUBLIC_ASSETS_PATH = path.join(root, "public")
  await mkdir(path.join(root, "public", "images", "silabo"), { recursive: true })
  await writeFile(path.join(root, "public", "images", "silabo", "logo-universidad.png"), "universidad")
  await writeFile(path.join(root, "public", "images", "silabo", "facultad.jpeg"), "facultad")
})

afterAll(async () => {
  delete process.env.STORAGE_PATH
  delete process.env.PUBLIC_ASSETS_PATH
  await rm(root, { recursive: true, force: true })
})

beforeEach(() => {
  answers = { nombre_campus: "Laguacoto", formacion_docente: text("Magíster"), temas: ["Redes", "Datos"] }
})

describe("canonical JSON (CanonicalHasher)", () => {
  it.each(golden.canonical.map((item, index) => [index, item] as const))("case %i matches Laravel byte for byte", (_index, item) => {
    expect(canonicalJson(item.value)).toBe(item.json)
    expect(canonicalHash(item.value)).toBe(item.hash)
  })
})

describe("SyllabusConditions::visibleSections", () => {
  it.each(golden.visible_sections.map((item, index) => [index, item] as const))("case %i matches Laravel", (_index, item) => {
    const result = visibleSections(item.sections as never, item.conditions as never)
    expect(canonicalJson(result)).toBe(canonicalJson(item.expected))
  })
})

describe("SyllabusSnapshot::build", () => {
  it("refuses to freeze a submission when the saved form does not pass validation", async () => {
    await expect(buildSyllabusSnapshot(SYLLABUS, { ...source(), templateForm: async () => ({ secciones: "no" }) })).rejects.toThrow("El formulario guardado de la plantilla no pasa la validación")
  })

  it("builds the version 10 snapshot with embedded logos, identification, variables and the form", async () => {
    const snapshot = await buildSyllabusSnapshot(SYLLABUS, source())
    expect(SNAPSHOT_VERSION).toBe(10)
    expect(snapshot.schema_version).toBe(SNAPSHOT_VERSION)
    expect(snapshot.template_id).toBe(goldenTemplate().id)
    expect(snapshot.template_name).toBe("Plantilla institucional de sílabo")
    expect(snapshot.template_definition).toEqual(template().definition)
    expect(snapshot.logos).toEqual({ institution: Buffer.from("universidad").toString("base64"), faculty: Buffer.from("facultad").toString("base64") })
    expect((snapshot.identification as Record<string, string>).shift).toBe("Matutina")
    expect(snapshot.form).toEqual({ secciones: FORM.secciones.map((section) => ({ ...section, ia_puede_leer: true })) })
  })

  it("freezes every question of the form with its answer, also the ones the identification card shows", async () => {
    const sections = (await buildSyllabusSnapshot(SYLLABUS, source())).sections as { key: string; title: string; fields: PhpRecord[] }[]
    expect(sections.map(({ key, title, fields }) => [key, title, fields.map((field) => [field.definition_id, field.key, field.label, field.quien_llena])])).toEqual([
      ["identificacion", "Identificación", [["nombre_campus", "nombre_campus", "Campus", "docente"], ["formacion_docente", "formacion_docente", "Formación", "docente"]]],
      ["contenidos", "Contenidos", [["temas", "temas", "Temas", "docente"], ["nota", "nota", "Nota", "docente"]]],
    ])
    const [[campus, formation], [topics, note]] = sections.map(({ fields }) => fields)
    expect(campus.value).toEqual({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Laguacoto", marks: [] }] }] })
    expect(JSON.stringify(formation.value)).toContain("Magíster")
    expect(JSON.stringify(topics.value)).toMatch(/Redes.*hardBreak.*Datos/)
    expect(note.value).toEqual({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [] }] })
  })

  it("leaves out the questions that are shown only for another answer", async () => {
    const form = {
      secciones: [
        {
          clave: "datos",
          titulo: "Datos",
          preguntas: [question("tiene", "Tiene", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"] } }), question("cual", "Cuál", { tipo: "corta", mostrar_si: { pregunta: "tiene", opciones: ["Sí"] } })],
        },
      ],
    }
    const keys = async (stored: Record<string, unknown>) => {
      answers = stored
      const snapshot = await buildSyllabusSnapshot(SYLLABUS, { ...source(), template: async () => formTemplate(goldenTemplate(), storedForm(form)), templateForm: async () => form })
      return (snapshot.sections as { fields: PhpRecord[] }[]).flatMap(({ fields }) => fields.map(({ key }) => key))
    }
    expect(await keys({ tiene: "Sí", cual: "Visual" })).toEqual(["tiene", "cual"])
    expect(await keys({ tiene: "No", cual: "Visual" })).toEqual(["tiene"])
    expect(await keys({})).toEqual(["tiene"])
  })

  it("freezes the initial text of a question the teacher left as it was", async () => {
    const form = { secciones: [{ clave: "etica", titulo: "Ética", preguntas: [question("conducta", "Conducta", { tipo: "parrafo", ajustes: { texto_inicial: text("El código de ética") } })] }] }
    const value = async (stored: Record<string, unknown>) => {
      answers = stored
      const snapshot = await buildSyllabusSnapshot(SYLLABUS, { ...source(), template: async () => formTemplate(goldenTemplate(), storedForm(form)), templateForm: async () => form })
      return JSON.stringify((snapshot.sections as { fields: PhpRecord[] }[])[0]!.fields[0]!.value)
    }
    expect(await value({})).toContain("El código de ética")
    expect(await value({ conducta: text("Lo del docente") })).not.toContain("El código de ética")
  })

  it("shows what a system datum decides, without the question it answers", async () => {
    const cuadricula = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "2.5 PUNTOS" }] }] }] }] }
    const under = (clave: string, opcion: string, rest: Record<string, unknown>) => question(clave, clave, { ...rest, mostrar_si: { pregunta: "practicas", opciones: [opcion] } })
    const form = (valor: string) => ({
      secciones: [
        {
          clave: "evaluacion",
          titulo: "Evaluación",
          preguntas: [question("practicas", "Prácticas", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"], segun: { dato: "materia", regla: "igual", valor } } }), under("con", "Sí", { tipo: "tabla", ajustes: { cuadricula } }), under("sin", "No", { tipo: "corta" })],
        },
      ],
    })
    const golden = goldenTemplate()
    const definition = { ...golden.definition, variables: { ...golden.definition.variables, materia: { source: "identification.subject" } } }
    const fields = async (valor: string) => {
      answers = { practicas: "No", sin: "Escrito" }
      const asked = form(valor)
      const snapshot = await buildSyllabusSnapshot(SYLLABUS, { ...source(), template: async () => formTemplate({ ...golden, definition }, storedForm(asked)), templateForm: async () => asked })
      return (snapshot.sections as { fields: PhpRecord[] }[]).flatMap((section) => section.fields.map(({ key, quien_llena, value }) => [key, quien_llena, JSON.stringify(value).includes("2.5 PUNTOS")]))
    }
    expect(await fields("Biología")).toEqual([["con", "institucional", true]])
    expect(await fields("Física")).toEqual([["sin", "docente", false]])
  })

  it("freezes only the answers the form accepts, by question key", async () => {
    answers = { ...answers, retirada: "Algo", nota: 5 }
    const snapshot = await buildSyllabusSnapshot(SYLLABUS, source())
    expect(snapshot.answers).toEqual({ nombre_campus: "Laguacoto", formacion_docente: text("Magíster"), temas: ["Redes", "Datos"] })
    expect(canonicalHash(snapshot)).toBe(canonicalHash(JSON.parse(canonicalJson(await buildSyllabusSnapshot(SYLLABUS, source())))))
  })

  it("freezes which Word document it prints with", async () => {
    const document = { id: "d0000000-0000-4000-8000-000000000001", sha256: "a".repeat(64) }
    const wordDocument = async (templateId: string) => (templateId === goldenTemplate().id ? document : null)
    expect((await buildSyllabusSnapshot(SYLLABUS, { ...source(), wordDocument })).word_document).toEqual(document)
    expect("word_document" in (await buildSyllabusSnapshot(SYLLABUS, { ...source(), wordDocument: async () => null }))).toBe(false)
    expect("word_document" in (await buildSyllabusSnapshot(SYLLABUS, source()))).toBe(false)
  })

  it("ignores «hidden_labels» of a stored definition and «label_in_document» of a stored snapshot: the name is kept and no mark is written", async () => {
    const [hidden, shown] = [{ key: "temas" }, { key: "nota" }]
    const snapshot = await buildSyllabusSnapshot(SYLLABUS, { ...source(), template: async () => ({ ...template(), definition: { ...template().definition, hidden_labels: [hidden.key] } }) })
    const stored = (snapshot.sections as PhpRecord[]).flatMap((section) => section.fields as PhpRecord[])
    for (const field of stored) expect(field).not.toHaveProperty("label_in_document")
    expect(stored.find((field) => field.key === hidden.key)?.label).toBeTruthy()

    const old = JSON.parse(JSON.stringify(snapshot)) as PhpRecord
    const oldFields = (old.sections as PhpRecord[]).flatMap((section) => section.fields as PhpRecord[])
    for (const field of oldFields) if (field.key === hidden.key) field.label_in_document = false
    const presented = (presentSnapshot(old).sections as PhpRecord[]).flatMap((section) => section.fields as PhpRecord[])
    expect(presented.find((field) => field.key === hidden.key)).toMatchObject({ label: stored.find((field) => field.key === hidden.key)?.label })
    for (const field of presented) expect(field).not.toHaveProperty("label_in_document")
    expect(presented.find((field) => field.key === shown.key)?.label).toBe(stored.find((field) => field.key === shown.key)?.label)
  })

  it("answers Laravel's model 404 when the institutional template does not exist", async () => {
    const response = await buildSyllabusSnapshot(SYLLABUS, { ...source(), template: async () => null }).catch((error: { response: Response }) => error.response)
    expect((response as Response).status).toBe(404)
    expect(await (response as Response).json()).toEqual({ message: "No se encontró el registro." })
  })
})
