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
  templateFormSchema.parse(formFromSections([{ key: "descripcion_asignatura", title: "Descripción", fields: [fieldOf(payload)] }])).secciones[0]!.preguntas[0]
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

describe("Escala lineal y Hora en el constructor", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("«Hora» no pide nada más y se guarda como hora", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Hora")

    expect(typeShown()).toBe("Hora")
    expect(savedQuestion(payload())).toEqual({ clave: "descripcion", nombre: fieldOf(payload()).label, tipo: "hora", obligatoria: true })
  })

  it("«Escala lineal» se guarda como escala, con su rango", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Escala lineal")

    expect(typeShown()).toBe("Escala lineal")
    expect(answerOf(payload()).attrs).toMatchObject({ kind: "escala" })
    expect(savedQuestion(payload())).toMatchObject({ tipo: "escala" })
  })
})
