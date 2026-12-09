import { beforeEach, describe, expect, it, vi } from "vitest"
import { BlockForm } from "@/components/domain/syllabus/BlockForm"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { renderWithProviders as render } from "@/test/render"

vi.mock("@/api/libraryCatalog", () => ({ searchLibraryCatalog: vi.fn() }))

const official = definition as unknown as TemplateDefinitionPayload

const labelNamed = (name: string): HTMLElement | undefined =>
  [...document.body.querySelectorAll<HTMLElement>('[data-slot="field-label"]')].find((label) => label.textContent?.startsWith(name))
const requiredMark = (name: string): boolean => Boolean(labelNamed(name)?.textContent?.includes("(obligatorio)"))

const unit = { nombre: "", resultado: "", semanas: [{ contenidos: "", acd_h: "", ape_h: "", aa_h: "", acd: "", ape: "", aa: "", evaluacion: "" }] }

describe("asterisco de obligatorio en los datos de una tabla", () => {
  beforeEach(() => setTemplateRuntime(official, { horas_docencia: "32", horas_practicas: "0", horas_autonomas: "32", semanas_periodo: "16" }))

  it("en una tabla sin reglas de llenado, solo lo marca el único dato que siempre se ve", () => {
    render(<BlockForm id="campo" kind="identificacion" blockProps={{}} value={{ disability: { answer: "si", type: "", description: "" } }} required onValueChange={vi.fn()} />)

    expect(requiredMark("Estudiantes con discapacidad")).toBe(true)
    expect(labelNamed("Tipo de discapacidad")).toBeDefined()
    expect(requiredMark("Tipo de discapacidad")).toBe(false)
    expect(requiredMark("Breve descripción")).toBe(false)
  })

  it("con reglas de llenado, lo marcan solo los datos que esas reglas piden", () => {
    render(<BlockForm id="campo" kind="unidades" blockProps={{}} value={{ units: [unit] }} required onValueChange={vi.fn()} />)

    expect(requiredMark("Nombre de la unidad")).toBe(true)
    expect(requiredMark("Resultados de aprendizaje")).toBe(true)
  })

  it("en un campo que no es obligatorio no marca nada", () => {
    render(<BlockForm id="campo" kind="identificacion" blockProps={{}} value={{ disability: { answer: "si", type: "", description: "" } }} onValueChange={vi.fn()} />)

    expect(requiredMark("Estudiantes con discapacidad")).toBe(false)
  })
})
