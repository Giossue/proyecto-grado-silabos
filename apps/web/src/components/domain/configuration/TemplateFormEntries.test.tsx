import { fireEvent, within } from "@testing-library/react"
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
const savedQuestion = (payload: TemplateDraftPayload) =>
  templateFormSchema.parse(formFromSections([{ key: "descripcion_asignatura", title: "Descripción", fields: [fieldOf(payload)] }], () => false)).secciones[0]!.preguntas[0]
const chooseType = async (label: string): Promise<void> => {
  await openMenu(card(ID).querySelector("[data-card-type]"))
  const item = [...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((entry) => entry.textContent?.trim() === label)
  expect(item, label).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}
const openMore = async (): Promise<HTMLElement> => {
  await openMenu(card(ID).querySelector("[data-card-more]"))
  fireEvent.click([...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.trim() === "Más ajustes…")!)
  await settle()
  return body().querySelector<HTMLElement>("[data-card-settings]")!
}

describe("Varias respuestas en el constructor", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("se elige en el menú con los textos, no pide nada más y se guarda como lista", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Varias respuestas")

    expect(card(ID).querySelector("[data-card-type]")!.textContent!.trim()).toBe("Varias respuestas")
    expect(body().querySelector('[role="alertdialog"]')).toBeNull()
    expect(card(ID).querySelector("[data-card-table], [data-card-options]")).toBeNull()
    expect(answerOf(payload()).attrs).toEqual({ kind: "lista", options: [], value: [] })
    expect(savedQuestion(payload())).toEqual({ clave: "descripcion", nombre: fieldOf(payload()).label, tipo: "lista", obligatoria: true, ia_puede_leer: false })

    await chooseType("Párrafo")
    expect(card(ID).querySelector("[data-card-type]")!.textContent!.trim()).toBe("Párrafo")
  })

  it("«Más ajustes…» pide cuántas respuestas, como mínimo y como máximo", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Varias respuestas")
    const window = await openMore()
    expect(window.querySelector('[data-setting="cuantas"] [data-setting-title]')!.textContent).toBe("Cuántas respuestas")

    await typeIn(within(window).getByLabelText("Mínimo"), "3")
    await typeIn(within(window).getByLabelText("Máximo"), "5x")
    expect(answerOf(payload()).attrs).toMatchObject({ minEntries: 3, maxEntries: 5 })
    expect(savedQuestion(payload())).toMatchObject({ tipo: "lista", ajustes: { minimo: 3, maximo: 5 } })

    await typeIn(within(window).getByLabelText("Máximo"), "2")
    expect(window.textContent).toContain("El mínimo no puede superar el máximo")
    await typeIn(within(window).getByLabelText("Mínimo"), "")
    expect(window.textContent).not.toContain("El mínimo no puede superar el máximo")
    expect(answerOf(payload()).attrs).not.toHaveProperty("minEntries")
    await pick(buttonIn(window, "Cerrar")!)
  })

  it("«Cuántas respuestas» solo sale en «Varias respuestas»", async () => {
    await mountForm({ template: officialTemplate() })
    await openMenu(card(ID).querySelector("[data-card-more]"))
    expect([...body().querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim())).not.toContain("Más ajustes…")
  })
})
