import { act, fireEvent } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, mountForm, officialTemplate, openMenu, pick } from "@/components/domain/configuration/templateFormTesting"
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
const saved = (payload: TemplateDraftPayload) => templateFormSchema.safeParse(formFromSections([{ key: "descripcion_asignatura", title: "Descripción", fields: [fieldOf(payload)] }]))
const typeShown = (): string => card(ID).querySelector("[data-card-type]")!.textContent!.trim()
const alert = (): HTMLElement | null => body().querySelector<HTMLElement>('[role="alertdialog"]')
const editorOf = (): Editor => (card(ID).querySelector("[data-grid] .ProseMirror") as HTMLElement & { editor: Editor }).editor
const chooseType = async (label: string): Promise<void> => {
  await openMenu(card(ID).querySelector("[data-card-type]"))
  fireEvent.click([...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((entry) => entry.textContent?.trim() === label)!)
  await settle()
}
const fillFirstCell = async (): Promise<void> => {
  act(() => {
    fireEvent.focus(card(ID).querySelector("[data-grid] .ProseMirror")!)
    editorOf().commands.setTextSelection(3)
  })
  await pick(card(ID).querySelector("[data-grid-options]")!)
  await pick(body().querySelector('[data-grid-content="docente"]')!)
}

describe("«Tabla» en el constructor", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    document.elementFromPoint = () => null
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList
    Range.prototype.getBoundingClientRect = () => new DOMRect()
    Object.defineProperty(Text.prototype, "getClientRects", { value: () => [], configurable: true })
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("se elige en el menú y empieza con una cuadrícula de tres por tres", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Tabla")

    expect(typeShown()).toBe("Tabla")
    expect(card(ID).querySelectorAll("[data-grid] td")).toHaveLength(9)
    expect(answerOf(payload()).attrs).toMatchObject({ kind: "tabla", options: [], value: {} })
    expect((answerOf(payload()).attrs!.table as unknown as DocumentNode).content).toHaveLength(3)
  })

  it("en los ajustes de la pregunta se dice si el docente puede agregar más tablas", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const repeats = async (): Promise<HTMLElement | null> => {
      await openMenu(card(ID).querySelector('[aria-label="Ajustes"]'))
      return body().querySelector<HTMLElement>("[data-table-repeat]")
    }
    expect(await repeats()).toBeNull()
    fireEvent.keyDown(body().querySelector('[role="menu"]')!, { key: "Escape" })
    await settle()
    await chooseType("Tabla")
    const table = () => answerOf(payload()).attrs!.table as unknown as DocumentNode

    fireEvent.click((await repeats())!)
    await settle()
    expect(table().attrs!.repeat).toEqual({ id: expect.stringMatching(/^tabla_[a-z0-9]{8}$/) })
    expect(card(ID).querySelectorAll("[data-grid] td")).toHaveLength(9)

    const item = (await repeats())!
    expect(item.getAttribute("aria-checked")).toBe("true")
    fireEvent.click(item)
    await settle()
    expect(table().attrs!.repeat).toBeNull()
  })

  it("se guarda con lo que lleva cada celda, y sin ninguna celda del docente lo dice", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Tabla")
    expect(saved(payload()).error?.issues.map((issue) => issue.message)).toEqual([`Elija al menos una celda que llene el docente en «${fieldOf(payload()).label}»`])

    await fillFirstCell()
    const question = saved(payload()).data!.secciones[0]!.preguntas[0]!
    expect(question).toMatchObject({ tipo: "tabla", obligatoria: true, ajustes: { cuadricula: { type: "table" } } })
    expect(JSON.stringify(question)).toContain('"singleLine":true')
  })

  it("en una tabla de solo texto no salen «Obligatoria» ni «Descripción»; con una celda del docente, sí", async () => {
    await mountForm({ template: officialTemplate() })
    const items = async (): Promise<string[]> => {
      await openMenu(card(ID).querySelector('[aria-label="Ajustes"]'))
      const shown = [...body().querySelectorAll<HTMLElement>('[role^="menuitem"]')].map((item) => item.textContent!.trim())
      fireEvent.keyDown(body().querySelector('[role="menu"]')!, { key: "Escape" })
      await settle()
      return shown
    }
    await chooseType("Tabla")
    expect(await items()).toEqual(["Mostrar solo si…", "El docente puede agregar más tablas como esta"])
    expect(card(ID).querySelector("[data-card-required]")).toBeNull()

    await fillFirstCell()
    expect(await items()).toEqual(["Descripción", "Mostrar solo si…", "El docente puede agregar más tablas como esta"])
    expect(card(ID).querySelector("[data-card-required]")).not.toBeNull()
  })

  it("cambiar de tipo avisa antes de perder la tabla, y una en blanco cambia sin preguntar", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("Tabla")
    await chooseType("Párrafo")
    expect(alert()).toBeNull()

    await chooseType("Tabla")
    await fillFirstCell()
    await chooseType("Párrafo")
    expect(alert()!.textContent).toContain("Se perderá la tabla de esta pregunta. Puede recuperarla con Ctrl+Z.")
    await pick(buttonIn(alert()!, "Cambiar tipo")!)
    expect(typeShown()).toBe("Párrafo")
    expect(JSON.stringify(fieldOf(payload()).content)).not.toContain("table")
  })
})
