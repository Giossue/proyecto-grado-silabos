import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { card, mountForm, openMenu, pick } from "@/components/domain/configuration/templateFormTesting"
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
const openOptions = (option: string) => openMenu(row(option).querySelector("button"))
const closeMenu = async (): Promise<void> => {
  fireEvent.keyDown(body().querySelector('[role="menu"]')!, { key: "Escape" })
  await settle()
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

  it("empieza con «Sí» y «No», y cada opción elige qué preguntas muestra, solo de las que siguen", async () => {
    const { payload } = await mountForm({ template })
    await choose("tiene", "Elegir y mostrar")
    expect([...card("tiene").querySelectorAll<HTMLInputElement>("[data-card-options] input")].map((input) => input.value)).toEqual(["Sí", "No"])

    await openOptions("o1")
    expect([...body().querySelectorAll('[role^="menuitem"]')].map((item) => item.textContent!.trim())).toEqual(["Tipo", "Detalle", "Nueva pregunta"])
    await act(async () => void fireEvent.click(menuItem("Tipo")))
    await settle()
    await act(async () => void fireEvent.click(menuItem("Detalle")))
    await settle()
    await closeMenu()

    expect(row("o1").textContent).toContain("Muestra «Tipo», «Detalle»")
    expect(row("o2").textContent).not.toContain("Muestra")
    expect([tag("tipo"), tag("detalle"), tag("antes")]).toEqual(["Se muestra si: «Discapacidad» es «Sí»", "Se muestra si: «Discapacidad» es «Sí»", undefined])
    expect(form(payload()).map(({ clave, mostrar_si }) => [clave, mostrar_si])).toEqual([
      ["antes", undefined],
      ["tiene", undefined],
      ["tipo", { pregunta: "tiene", opciones: ["Sí"] }],
      ["detalle", { pregunta: "tiene", opciones: ["Sí"] }],
    ])

    await openOptions("o1")
    await act(async () => void fireEvent.click(menuItem("Detalle")))
    await settle()
    expect(form(payload())[3]).not.toHaveProperty("mostrar_si")
  })

  it("«Nueva pregunta» la agrega debajo, ya con su condición", async () => {
    const { payload } = await mountForm({ template })
    await choose("tiene", "Elegir y mostrar")
    await openOptions("o2")
    await pick(menuItem("Nueva pregunta"))

    const fields = payload().sections[0]!.fields
    expect(fields.map(({ key }) => key)).toEqual(["antes", "tiene", expect.stringMatching(/^campo/), "tipo", "detalle"])
    expect(fields[2]!.show_if).toEqual({ response: expect.stringMatching(/^r_/), options: ["o2"] })
    expect(row("o2").textContent).toContain("Muestra «Pregunta sin nombre»")
  })

  it("los demás tipos con opciones no muestran esos botones", async () => {
    await mountForm({ template })
    await choose("tiene", "Elegir una")
    expect(card("tiene").querySelector("[data-option-shows]")).toBeNull()
  })
})
