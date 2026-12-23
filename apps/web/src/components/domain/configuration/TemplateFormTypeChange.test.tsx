import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, mountForm, openMenu, pick } from "@/components/domain/configuration/templateFormTesting"
import { LIST_KIND, NUMBER_KIND, emptyResponse, type ResponseSettings } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
type Field = Template["sections"][number]["fields"][number]

const yesNo = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }]
const doc = (...inline: DocumentNode[]): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", ...(inline.length ? { content: inline } : {}) }] })
const answer = (kind: string, settings: ResponseSettings, logic: { id?: string } = {}, options: typeof yesNo = []) => doc(emptyResponse(kind, options, settings, logic))
const field = (id: string, label: string, content: DocumentNode, rest: Partial<Field> = {}): Field => ({ id, key: id, label, quien_llena: "carrera", content, ...rest })
const templateWith = (...fields: Field[]): Template => ({ id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" }, sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields }] })
const warning = (): HTMLElement | null => body().querySelector<HTMLElement>('[role="alertdialog"]')
const typeOf = (id: string): string => card(id).querySelector("[data-card-type]")!.textContent!.trim()
const chooseType = async (id: string, label: string): Promise<void> => {
  await openMenu(card(id).querySelector("[data-card-type]"))
  const item = [...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((entry) => entry.textContent?.trim() === label)
  expect(item, label).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}
const conditionOf = (payload: TemplateDraftPayload, key: string) => payload.sections[0]!.fields.find((item) => item.key === key)!.show_if

describe("Cambiar el tipo de respuesta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("cuando se pierde algo pide confirmar y dice qué: el texto inicial, el mínimo y el máximo o «Con decimales», y al confirmar se pierde de verdad", async () => {
    const start = doc({ type: "text", text: "Respeto" })
    const { handle } = await mountForm({
      template: templateWith(
        field("texto", "Texto", doc(), { texto_inicial: start }),
        field("temas", "Temas", answer(LIST_KIND, { minEntries: 2, maxEntries: 4 })),
        field("horas", "Horas", answer(NUMBER_KIND, { decimals: true })),
        field("cupos", "Cupos", answer(NUMBER_KIND, { maxValue: 40 })),
      ),
    })
    const asked = (key: string) => handle.current!.form().secciones[0]!.preguntas.find((question) => question.clave === key)!
    const decimals = () => card("horas").querySelector("[data-card-decimals]")!.getAttribute("aria-checked")

    await chooseType("texto", "Respuesta corta")
    expect(warning()!.textContent).toContain("Se perderá el texto inicial de esta pregunta. Puede recuperarlo con Ctrl+Z.")
    await pick(buttonIn(warning()!, "Cancelar")!)
    expect(typeOf("texto")).toBe("Párrafo")
    expect(asked("texto")).toMatchObject({ ajustes: { texto_inicial: start } })
    await chooseType("texto", "Respuesta corta")
    await pick(buttonIn(warning()!, "Cambiar tipo")!)
    await chooseType("texto", "Párrafo")
    expect(warning()).toBeNull()
    expect(card("texto").querySelector("[data-card-text]")).toBeNull()
    expect(asked("texto")).not.toHaveProperty("ajustes")

    await chooseType("temas", "Respuesta corta")
    expect(warning()!.textContent).toContain("Se perderán el mínimo y el máximo de esta pregunta. Puede recuperarlos con Ctrl+Z.")
    await pick(buttonIn(warning()!, "Cambiar tipo")!)
    await chooseType("temas", "Varias respuestas")
    expect(warning()).toBeNull()
    expect(asked("temas")).not.toHaveProperty("ajustes")

    await chooseType("horas", "Respuesta corta")
    expect(warning()!.textContent).toContain("Se perderá el ajuste «Con decimales» de esta pregunta. Puede recuperarlo con Ctrl+Z.")
    await pick(buttonIn(warning()!, "Cambiar tipo")!)
    await chooseType("horas", "Número")
    expect(warning()).toBeNull()
    expect(decimals()).toBe("false")
    expect(asked("horas")).not.toHaveProperty("ajustes")

    await chooseType("cupos", "Fecha")
    expect(warning()!.textContent).toContain("Se perderán el mínimo y el máximo de esta pregunta. Puede recuperarlos con Ctrl+Z.")
    await pick(buttonIn(warning()!, "Cancelar")!)
    expect(asked("cupos")).toMatchObject({ ajustes: { maximo: 40 } })

    await undoShortcut()
    await undoShortcut()
    expect([typeOf("horas"), decimals()]).toEqual(["Número", "true"])
  })

})
