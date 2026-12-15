import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplateDraftPayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { card, chooseInCardMenu, mountForm, officialTemplate, openMenu, pick } from "@/components/domain/configuration/templateFormTesting"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const ID = "f-descripcion"
const fieldOf = (payload: TemplateDraftPayload) => payload.sections.flatMap((section) => section.fields).find((field) => field.key === "descripcion")!
const savedQuestion = (payload: TemplateDraftPayload) =>
  templateFormSchema.parse(formFromSections([{ key: "descripcion_asignatura", title: "Descripción", fields: [fieldOf(payload)] }])).secciones[0]!.preguntas[0]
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

const listed = () => [...body().querySelectorAll<HTMLElement>('[role="option"]')]
const typeIn = async (input: HTMLInputElement, value: string): Promise<void> => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  setter.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
  await settle()
}

describe("Validación de «Respuesta corta»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("la fila elige regla, valor y mensaje y se guarda en `ajustes.validacion`; quitarla la borra", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    expect(card(ID).querySelector("[data-card-validation]")).toBeNull()

    await chooseType("Respuesta corta")
    await chooseInCardMenu(ID, "Validación de la respuesta")
    const row = (): HTMLElement => card(ID).querySelector<HTMLElement>("[data-card-validation]")!
    expect(row()).not.toBeNull()
    expect(savedQuestion(payload())).toEqual({ clave: "descripcion", nombre: fieldOf(payload()).label, tipo: "corta", obligatoria: true })

    await openMenu(row().querySelector("[data-validation-rule]"))
    await openMenu(listed().find((item) => item.textContent === "Longitud máxima")!)
    await typeIn(row().querySelector<HTMLInputElement>("[data-validation-value]")!, "10")
    await typeIn(row().querySelector<HTMLInputElement>("[data-validation-message]")!, "Muy largo")
    expect(savedQuestion(payload())).toMatchObject({ tipo: "corta", ajustes: { validacion: { regla: "longitud_maxima", valor: "10", mensaje: "Muy largo" } } })

    await pick(row().querySelector<HTMLElement>("[data-validation-remove]")!)
    expect(card(ID).querySelector("[data-card-validation]")).toBeNull()
    expect(savedQuestion(payload())).not.toHaveProperty("ajustes")
  })

  it("cambiar a otro tipo avisa que se pierde la validación", async () => {
    await mountForm({ template: officialTemplate() })
    await chooseType("Respuesta corta")
    await chooseInCardMenu(ID, "Validación de la respuesta")
    await openMenu(card(ID).querySelector("[data-validation-rule]"))
    await openMenu(listed().find((item) => item.textContent === "Es un correo electrónico")!)
    await openMenu(card(ID).querySelector("[data-card-type]"))
    const item = [...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((entry) => entry.textContent?.trim() === "Número")!
    fireEvent.click(item)
    await settle()
    expect(body().querySelector('[role="alertdialog"]')!.textContent).toContain("la validación de la respuesta")
  })
})
