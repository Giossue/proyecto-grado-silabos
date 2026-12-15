import { describe, expect, it } from "vitest"
import { formTemplate } from "./formTemplate"
import { syllabusSectionPayload } from "./templatePresentation"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"

const form = (descripcion?: string) =>
  templateFormSchema.parse({ secciones: [{ clave: "datos", titulo: "Datos", ...(descripcion === undefined ? {} : { descripcion }), preguntas: [{ clave: "nombre", nombre: "Nombre", tipo: "corta", obligatoria: false }] }] })
const payloadOf = (descripcion?: string) => {
  const template = formTemplate({ id: "t1", modifiedAt: "2026-01-01", definition: { document: {}, variables: {}, blocks: {} } as never }, form(descripcion))
  return syllabusSectionPayload(template.sections[0]!, () => null, {}, template.definition)
}

describe("Descripción de la sección en el sílabo", () => {
  it("llega al formulario del docente cuando la sección la tiene y no aparece cuando no", () => {
    expect(payloadOf("Datos generales")).toMatchObject({ title: "Datos", description: "Datos generales" })
    expect(payloadOf()).not.toHaveProperty("description")
  })

  it("el esquema la recorta, la limita a 300 caracteres y rechaza una descripción en blanco", () => {
    expect(form("  Con espacios  ").secciones[0]!.descripcion).toBe("Con espacios")
    expect(templateFormSchema.safeParse({ secciones: [{ clave: "d", titulo: "D", descripcion: "   ", preguntas: [] }] }).success).toBe(false)
    expect(templateFormSchema.safeParse({ secciones: [{ clave: "d", titulo: "D", descripcion: "x".repeat(301), preguntas: [] }] }).success).toBe(false)
  })
})
