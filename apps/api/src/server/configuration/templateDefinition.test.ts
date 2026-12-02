import { readFile } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { templateFromAnyLanguage } from "./templateSpanish"
import { DEFINITION_KEYS, defineTemplate, SOURCES } from "./templateDefinition"
import { officialDefinition, officialSections } from "./officialTemplate"
import { TemplateValidationError } from "./templateRuntime"
import { resolveVariables } from "./templatePresentation"
import { buildIdentification } from "../syllabus/identificationCard"

const sections = [
  { key: "identificacion", fields: [{ key: "asignatura", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph" }] } }] },
  { key: "identificacion", fields: [{ key: "formacion_docente", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph" }] } }] },
]

function errorsOf(work: () => unknown): unknown {
  try {
    work()
  } catch (error) {
    if (error instanceof TemplateValidationError) return error.errors
    throw error
  }
  return null
}

describe("teacher fields in the template definition", () => {
  it("accepts the list of fields the teacher fills and keeps it in the definition", () => {
    expect(DEFINITION_KEYS).toContain("teacher_fields")
    expect(defineTemplate({ teacher_fields: ["formacion_docente", "formacion_docente"] }, sections).teacher_fields).toEqual(["formacion_docente"])
    expect(defineTemplate({}, sections).teacher_fields).toEqual([])
  })

  it("rejects a teacher field that is not a field of the template", () => {
    expect(errorsOf(() => defineTemplate({ teacher_fields: ["otro"] }, sections))).toEqual({ definition: ["teacher_fields: «otro» no es un campo de la plantilla."] })
    expect(errorsOf(() => defineTemplate({ teacher_fields: "formacion_docente" }, sections))).toEqual({ definition: ["«teacher_fields» debe ser una lista de claves de campo."] })
  })

  it("puts the campus, the corequisites and the teacher formation in the official template, after the subject card", () => {
    const identification = officialSections().find((section) => section.key === "identificacion")
    expect(identification?.fields.map((field) => [field.key, field.label, field.responsible])).toEqual([
      ["asignatura", "", "carrera"],
      ["nombre_campus", "Campus universitario", "carrera"],
      ["correquisitos_asignatura", "Correquisitos", "carrera"],
      ["formacion_docente", "Formación y experiencia académica-investigativa", "carrera"],
    ])
    expect(officialDefinition().teacher_fields).toEqual(["asignatura", "nombre_campus", "correquisitos_asignatura", "formacion_docente", "unidades", "contribucion_perfil", "conducta_etica", "bibliografia", "bibliografia_complementaria"])
  })

  it("feeds the campus and the corequisites of the card from what the teacher writes, not from the curriculum", () => {
    expect(SOURCES).not.toContain("identification.campus")
    expect(SOURCES).not.toContain("identification.corequisites")
    const variables = officialDefinition().variables
    expect(variables.nombre_campus?.source).toBe("identification.teacher_campus")
    expect(variables.correquisitos_asignatura?.source).toBe("identification.teacher_corequisites")
    expect(variables.formacion_docente?.source).toBe("identification.formation")
    const legacy = { variables: { nombre_campus: { label: "Campus", source: "identification.campus" } } }
    expect(errorsOf(() => defineTemplate(legacy, sections))).toEqual({ definition: ["variables.nombre_campus.source: use una de las fuentes del sistema (ver el manual técnico)."] })
  })
})

describe("malla of the syllabus as a template variable", () => {
  it("lets a template show the malla of the subject, empty for syllabi stored before mallas existed", () => {
    const definition = defineTemplate({ variables: { nombre_malla: { label: "Malla", source: "identification.curriculum", sample: "Malla 2022" } } }, sections)
    const current = buildIdentification({ curriculum: { name: "Malla SW-8" } }, [], [], [])
    const old = buildIdentification({ curriculum: { cycle_count: 8 } }, [], [], [])
    expect(resolveVariables(definition, { identification: current }).nombre_malla).toBe("Malla SW-8")
    expect(resolveVariables(definition, { identification: old }).nombre_malla).toBe("")
  })

  it("keeps the layout of the official template: the malla is not one of its variables", () => {
    expect(Object.values(officialDefinition().variables).map((variable) => variable.source)).not.toContain("identification.curriculum")
  })
})

describe("sources of the variables in plantilla.schema.json", () => {
  it("lists every source the server accepts, in Spanish and with the former English names", async () => {
    const schema = JSON.parse(await readFile(path.join(process.cwd(), "src", "server", "configuration", "plantilla.schema.json"), "utf8")) as { $defs: { variableSource: { anyOf: { enum: string[] }[] } } }
    const [spanish, english] = schema.$defs.variableSource.anyOf.map((branch) => branch.enum)
    const translated = spanish.map((source) => (templateFromAnyLanguage({ variables: { x: { fuente: source } } }) as { variables: { x: { source: string } } }).variables.x.source)

    expect(translated).toEqual(SOURCES)
    expect(english).toEqual(SOURCES)
  })
})
