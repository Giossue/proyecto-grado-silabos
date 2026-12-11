import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body } from "@/components/domain/configuration/templateBuilderTesting"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { card, chooseInCardMenu, confirmRemove, mountForm, openMenu, pick, removeDialog, typeIn } from "@/components/domain/configuration/templateFormTesting"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  checkTemplateDraft: vi.fn(),
  previewTemplateDraft: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
  setTemplateAiPermission: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
type Field = Template["sections"][number]["fields"][number]

const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
const question = (id: string, label: string) => ({ id, key: id, label, quien_llena: "carrera", content: plain }) as Field
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [question("antes", "Antes"), question("tiene", "Discapacidad"), question("tipo", "Tipo"), question("detalle", "Detalle")] }],
}

const menuItem = (name: string): HTMLElement => [...body().querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((item) => item.textContent!.trim() === name)!
const choose = async (id: string, type: string): Promise<void> => {
  await openMenu(card(id).querySelector("[data-card-type]"))
  await pick(menuItem(type))
}
const row = (option: string): HTMLElement => card("tiene").querySelector<HTMLElement>(`[data-option-shows="${option}"]`)!
const nested = (): string[] => [...body().querySelectorAll("[data-nested]:has([data-nest-line]) [data-field-card]")].map((item) => item.getAttribute("data-field-card")!)
const addTo = async (option: string, name: string): Promise<string> => {
  await pick(row(option).querySelector("button")!)
  const created = document.activeElement!.closest("[data-field-card]")!.getAttribute("data-field-card")!
  await typeIn(card(created).querySelector("[data-card-name]"), name)
  return created
}
const form = (payload: TemplateDraftPayload) => templateFormSchema.parse(formFromSections(payload.sections, () => false)).secciones[0]!.preguntas
const tag = (id: string) => card(id).querySelector("[data-condition-tag]")?.textContent?.trim()

describe("Elegir y mostrar", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("empieza con «Sí» y «No», y cada opción agrega sus propias preguntas, debajo y con una línea que las une", async () => {
    const { payload } = await mountForm({ template })
    await choose("tiene", "Elegir y mostrar")
    expect([...card("tiene").querySelectorAll<HTMLInputElement>("[data-card-options] input")].map((input) => input.value)).toEqual(["Sí", "No"])

    const tipo = await addTo("o1", "Cuál")
    const detalle = await addTo("o1", "Detalle de cuál")
    const otra = await addTo("o2", "Por qué no")

    expect(row("o1").textContent).toContain("Muestra «Cuál», «Detalle de cuál»")
    expect(row("o2").textContent).toContain("Muestra «Por qué no»")
    expect(nested()).toEqual([tipo, detalle, otra])
    expect([...body().querySelectorAll("[data-card-number]")].map((item) => item.textContent)).toEqual(["1", "2", "2.1", "2.2", "2.3", "3", "4"].map((number) => `Pregunta ${number}`))
    expect([tag(tipo), tag(otra), tag("antes")]).toEqual(["Se muestra si: «Discapacidad» es «Sí»", "Se muestra si: «Discapacidad» es «No»", undefined])
    expect(form(payload()).map(({ nombre, mostrar_si }) => [nombre, mostrar_si?.opciones])).toEqual([
      ["Antes", undefined],
      ["Discapacidad", undefined],
      ["Cuál", ["Sí"]],
      ["Detalle de cuál", ["Sí"]],
      ["Por qué no", ["No"]],
      ["Tipo", undefined],
      ["Detalle", undefined],
    ])
  })

  it("sus preguntas se mueven con ella, no salen de ella y se eliminan con ella", async () => {
    const { payload } = await mountForm({ template })
    await choose("tiene", "Elegir y mostrar")
    const cual = await addTo("o1", "Cuál")
    const names = () => payload().sections[0]!.fields.map(({ label }) => label)

    expect(card(cual).querySelector<HTMLButtonElement>("[data-move-up]")!.disabled).toBe(true)
    expect(card(cual).querySelector<HTMLButtonElement>("[data-move-down]")!.disabled).toBe(true)
    await pick(card("tiene").querySelector<HTMLElement>("[data-move-up]")!)
    expect(names()).toEqual(["Discapacidad", "Cuál", "Antes", "Tipo", "Detalle"])
    await pick(card("antes").querySelector<HTMLElement>("[data-move-up]")!)
    expect(names()).toEqual(["Antes", "Discapacidad", "Cuál", "Tipo", "Detalle"])

    await chooseInCardMenu("tiene", "Eliminar")
    expect(removeDialog()!.textContent).toContain("También se eliminará la pregunta que muestra")
    await confirmRemove()
    expect(names()).toEqual(["Antes", "Tipo", "Detalle"])
  })

  it("los demás tipos con opciones no muestran esos botones", async () => {
    await mountForm({ template })
    await choose("tiene", "Elegir una")
    expect(card("tiene").querySelector("[data-option-shows]")).toBeNull()
  })
})
