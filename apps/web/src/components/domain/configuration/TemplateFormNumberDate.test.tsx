import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { card, mountForm, officialTemplate, openMenu, pick } from "@/components/domain/configuration/templateFormTesting"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const ID = "f-descripcion"
const fieldOf = (payload: TemplateDraftPayload) => payload.sections.flatMap((section) => section.fields).find((field) => field.key === "descripcion")!
const answerOf = (payload: TemplateDraftPayload): DocumentNode => fieldOf(payload).content.content![0]!.content![0]!
const savedQuestion = (payload: TemplateDraftPayload) =>
  templateFormSchema.parse(formFromSections([{ key: "descripcion_asignatura", title: "Descripción", fields: [fieldOf(payload)] }], () => false)).secciones[0]!.preguntas[0]
const typeShown = (): string => card(ID).querySelector("[data-card-type]")!.textContent!.trim()
const openTypes = async (): Promise<HTMLElement> => {
  await openMenu(card(ID).querySelector("[data-card-type]"))
  return body().querySelector<HTMLElement>('[role="menu"]')!
}
const chooseType = async (label: string): Promise<void> => {
  const item = [...(await openTypes()).querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((entry) => entry.textContent?.trim() === label)
  expect(item, label).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}

describe("Número y Fecha en el constructor", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("el menú los ofrece juntos y sin «Hora»", async () => {
    await mountForm({ template: officialTemplate() })
    const items = [...(await openTypes()).querySelectorAll('[role="menuitemradio"], [role="separator"]')]

    expect(items.map((item) => (item.getAttribute("role") === "separator" ? "|" : item.textContent?.trim()))).toEqual([
      "Respuesta corta", "Párrafo", "Varias respuestas", "|", "Elegir una", "Elegir varias", "Elegir y mostrar", "|", "Número", "Fecha", "|", "Tabla",
    ])
  })

  it("«Número» pregunta si lleva decimales, sin pedir ningún formato, y los guarda solo si los lleva", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Número")

    const decimals = (): HTMLButtonElement => card(ID).querySelector<HTMLButtonElement>("[data-card-decimals]")!
    expect(typeShown()).toBe("Número")
    expect(card(ID).querySelector(`label[for="${decimals().id}"]`)!.textContent).toBe("Con decimales")
    expect(decimals().getAttribute("aria-checked")).toBe("false")
    expect(card(ID).querySelector("select")).toBeNull()
    expect(card(ID).textContent).not.toContain("Horas")
    expect(answerOf(payload()).attrs).toEqual({ kind: "numero", options: [], value: null })
    expect(savedQuestion(payload())).toEqual({ clave: "descripcion", nombre: fieldOf(payload()).label, tipo: "numero", obligatoria: true, ia_puede_leer: false })

    await pick(decimals())
    expect(answerOf(payload()).attrs).toEqual({ kind: "numero", options: [], value: null, decimals: true })
    expect(savedQuestion(payload())).toMatchObject({ tipo: "numero", ajustes: { decimales: true } })
    await pick(decimals())
    expect(savedQuestion(payload())).not.toHaveProperty("ajustes")
  })

  it("«Fecha» no pide nada más y se guarda como fecha", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Fecha")

    expect(typeShown()).toBe("Fecha")
    expect(card(ID).querySelector("[data-card-decimals], [data-card-options]")).toBeNull()
    expect(answerOf(payload()).attrs).toEqual({ kind: "fecha", options: [], value: "" })
    expect(savedQuestion(payload())).toEqual({ clave: "descripcion", nombre: fieldOf(payload()).label, tipo: "fecha", obligatoria: true, ia_puede_leer: false })

    await chooseType("Párrafo")
    expect(typeShown()).toBe("Párrafo")
  })
})
