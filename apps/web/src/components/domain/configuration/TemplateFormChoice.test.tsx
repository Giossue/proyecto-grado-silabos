import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, mountForm, officialTemplate, openMenu, pick, typeIn } from "@/components/domain/configuration/templateFormTesting"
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
const titlesOf = (payload: TemplateDraftPayload): string[] => (answerOf(payload).attrs!.options as Array<{ title: string }>).map((option) => option.title)
const savedQuestion = (payload: TemplateDraftPayload) => {
  const form = templateFormSchema.parse(formFromSections([{ key: "descripcion_asignatura", title: "Descripción", fields: [fieldOf(payload)] }], () => false))
  return form.secciones[0]!.preguntas[0]
}
const typeOf = (): string => card(ID).querySelector("[data-card-type]")!.textContent!.trim()
const option = (index: number): HTMLInputElement => card(ID).querySelector<HTMLInputElement>(`[aria-label="Opción ${index}"]`)!
const warning = (): HTMLElement | null => body().querySelector('[role="alertdialog"]')
const chooseType = async (label: string): Promise<void> => {
  await openMenu(card(ID).querySelector("[data-card-type]"))
  const item = [...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((entry) => entry.textContent?.trim() === label)
  expect(item, label).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}
const addOption = async (after: number, title: string): Promise<void> => {
  fireEvent.keyDown(option(after), { key: "Enter" })
  await settle()
  await typeIn(option(after + 1), title)
}

describe("Elegir una y Elegir varias", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("«Elegir una» y «Elegir varias» están en el menú de tipos, debajo de los textos", async () => {
    await mountForm({ template: officialTemplate() })
    await openMenu(card(ID).querySelector("[data-card-type]"))

    const entries = [...body().querySelectorAll('[role="menu"] [role="menuitemradio"], [role="menu"] [role="separator"]')]
    expect(entries.slice(0, 6).map((entry) => (entry.getAttribute("role") === "separator" ? "|" : entry.textContent?.trim()))).toEqual(["Respuesta corta", "Párrafo", "Varias respuestas", "|", "Elegir una", "Elegir varias"])
  })

  it("al elegirla queda lista para escribir la primera opción, y se guarda con sus opciones", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Elegir una")

    expect(typeOf()).toBe("Elegir una")
    expect(document.activeElement).toBe(option(1))
    expect([option(1).selectionStart, option(1).selectionEnd]).toEqual([0, "Opción 1".length])

    await typeIn(option(1), "Guaranda")
    await addOption(1, "San Miguel")
    expect(titlesOf(payload())).toEqual(["Guaranda", "San Miguel"])
    expect(savedQuestion(payload())).toMatchObject({ tipo: "desplegable", obligatoria: true, ajustes: { opciones: ["Guaranda", "San Miguel"] } })
  })

  it("volver a «Párrafo» sin haber escrito opciones no pregunta nada; con opciones escritas avisa antes", async () => {
    await mountForm({ template: officialTemplate() })
    await chooseType("Elegir una")
    await chooseType("Párrafo")
    expect(warning()).toBeNull()
    expect(typeOf()).toBe("Párrafo")

    await chooseType("Elegir una")
    await typeIn(option(1), "Guaranda")
    await chooseType("Párrafo")
    expect(warning()!.textContent).toContain("Se perderán las opciones de esta pregunta. Puede recuperarlas con Ctrl+Z")
    await pick(buttonIn(warning()!, "Cancelar")!)
    expect(typeOf()).toBe("Elegir una")
  })

  it("avisa cuando una opción está repetida, y no la guarda dos veces", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Elegir una")
    await typeIn(option(1), "Guaranda")
    await addOption(1, "guaranda ")

    expect(card(ID).querySelector("[data-option-repeated]")!.textContent).toBe("La opción «guaranda» está repetida")
    expect(option(1).getAttribute("aria-invalid")).toBeNull()
    expect(option(2).getAttribute("aria-invalid")).toBe("true")
    expect(titlesOf(payload())).toEqual(["Guaranda"])

    await typeIn(option(2), "San Miguel")
    expect(card(ID).querySelector("[data-option-repeated]")).toBeNull()
    expect(titlesOf(payload())).toEqual(["Guaranda", "San Miguel"])
  })

  it("pasar de «Elegir una» a «Elegir varias» conserva las opciones sin preguntar nada, y se guarda como casillas", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Elegir una")
    await typeIn(option(1), "Pizarra")
    await addOption(1, "Proyector")
    await chooseType("Elegir varias")

    expect(warning()).toBeNull()
    expect(typeOf()).toBe("Elegir varias")
    expect(savedQuestion(payload())).toMatchObject({ tipo: "casillas", ajustes: { opciones: ["Pizarra", "Proyector"] } })

    await chooseType("Elegir una")
    expect(savedQuestion(payload())).toMatchObject({ tipo: "desplegable", ajustes: { opciones: ["Pizarra", "Proyector"] } })
  })

  it("«Elegir varias» en una pregunta nueva deja el cursor en la primera opción y avisa antes de perder las escritas", async () => {
    await mountForm({ template: officialTemplate() })
    await chooseType("Elegir varias")
    expect(document.activeElement).toBe(option(1))
    await typeIn(option(1), "Pizarra")

    await chooseType("Respuesta corta")
    expect(warning()!.textContent).toContain("Se perderán las opciones de esta pregunta")
  })

  it("«Elegir una» es siempre una lista desplegable: «Ajustes» ya no lo pregunta", async () => {
    await mountForm({ template: officialTemplate() })
    await chooseType("Elegir una")
    await openMenu(card(ID).querySelector("[data-card-more]"))

    expect(body().querySelector('[role="menu"]')!.textContent).toContain("Obligatoria")
    expect(body().querySelector('[role="menu"]')!.textContent).not.toContain("desplegable")
  })
})
