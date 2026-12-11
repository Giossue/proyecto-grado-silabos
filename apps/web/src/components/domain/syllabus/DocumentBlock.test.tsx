import { beforeEach, describe, expect, it } from "vitest"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { renderWithProviders as render } from "@/test/render"

const official = definition as unknown as TemplateDefinitionPayload
const block = (kind: string, value: Record<string, unknown> = {}): DocumentNode => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind, props: {}, value } }] })
const show = (value: DocumentNode): HTMLElement => render(<FreeTextContent value={value} />).container

describe("bloques de los sílabos del formato anterior", () => {
  beforeEach(() => setTemplateRuntime(official, { nombre_facultad: "Ciencias", formacion_docente: "Formación escrita en el sílabo", horas_docencia: "32", horas_practicas: "0", horas_autonomas: "32", semanas_periodo: "16" }))

  it("la identificación se lee como una sola tabla con los datos del sistema y la respuesta marcada", () => {
    const container = show(block("identificacion", { disability: { answer: "si", type: "Visual", description: "Baja visión" } }))
    expect(container.querySelectorAll("table")).toHaveLength(1)
    expect(container.textContent).toContain("FACULTAD: Ciencias")
    expect(container.textContent).toContain("Formación escrita en el sílabo")
    expect(container.textContent).toContain("Tipo de discapacidad: Visual")
    expect([...container.querySelectorAll("td")].map((item) => item.textContent)).toContain("X")
  })

  it("las unidades se leen con la tabla oficial y las semanas numeradas del 1 al 16", () => {
    const week = { contenidos: "", acd_h: "", ape_h: "", aa_h: "", acd: "", ape: "", aa: "", evaluacion: "" }
    const container = show(block("unidades", { units: Array.from({ length: 4 }, () => ({ nombre: "", resultado: "", semanas: Array.from({ length: 4 }, () => week) })) }))
    expect(container.querySelectorAll("table")).toHaveLength(4)
    expect(container.textContent).toContain("Nombre de la unidad")
    expect(container.textContent).toContain("DOCENCIA")
    expect(container.textContent).toContain("Total, horas")
    expect([...container.querySelectorAll("td")].map((cell) => cell.textContent)).toContain("16")
  })

  it("la evaluación reparte los puntos según haya o no horas de práctico-experimental", () => {
    const without = show(block("evaluacion")).textContent
    expect(without).toContain("3.0 PUNTOS")
    expect(without).not.toContain("práctico-experimental")

    setTemplateRuntime(official, { horas_practicas: "16" })
    const withPractice = show(block("evaluacion")).textContent
    expect(withPractice).toContain("2.5 PUNTOS")
    expect(withPractice).toContain("práctico-experimental")
  })

  it("la bibliografía se lee como tabla, con los siete títulos y una fila por libro", () => {
    const empty = { autor: "", titulo: "", anio: "", ciudad: "", editorial: "", isbn: "", codigo: "" }
    const container = show(block("bibliografia", { libros: [{ ...empty, titulo: "Proyectos de inversión", isbn: "9789563431063" }, { ...empty, titulo: "Zootecnia básica" }] }))
    expect([...container.querySelectorAll("th")].map((item) => item.textContent)).toEqual(["Autor", "Título", "Año", "Ciudad", "Editorial", "ISBN", "Código"])
    expect(container.querySelectorAll("tr")).toHaveLength(3)
    expect(container.textContent).toContain("9789563431063")
  })
})
