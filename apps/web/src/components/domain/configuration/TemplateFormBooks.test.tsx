import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { BlockDesignState, DesignedTable, RepeatableTableDesign } from "@/api/template"
import { body, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, changedFields, mountForm, officialTemplate, pick, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const TABLE = "Tabla (el docente agrega filas)"
const MAP = { author: "autor", title: "titulo", year: "anio", place: "ciudad", publisher: "editorial", isbn: "isbn", format: "codigo" }
const column = (key: string, title: string, required = false) => ({ key, title, type: "text" as const, max_length: 1000, multiline: false, width: null, required })
const books: RepeatableTableDesign = {
  kind: "bibliografia", label: "Bibliografía", list: "libros", item: "libro", min: 1, max: 40, initial: 1, band: "#E1E9F4",
  header: { background: "#4F81BD", color: "#FFFFFF", size: 9, bold: false },
  columns: [column("autor", "Autor"), column("titulo", "Título", true), column("anio", "Año"), column("ciudad", "Ciudad"), column("editorial", "Editorial"), column("isbn", "ISBN"), column("codigo", "Código")],
  extras: { rules: [{ code: "libros_sin_titulo" }], list_error: { message: "La bibliografía admite de 1 a 40 libros.", signature: [1, 40, "libro"] }, catalog: { list: "libros", map: MAP } },
}
const designs: Record<string, BlockDesignState> = { bibliografia: { design: books, reason: null } }
const designed = (sent: RepeatableTableDesign): DesignedTable => ({
  kind: sent.kind,
  definition: { ...(definition.blocks.bibliografia as unknown as BlockDefinition), label: sent.label },
  design: sent,
  initial: { libros: [{}] },
})

const editor = (id: string): HTMLElement => card(id).querySelector<HTMLElement>("[data-card-table]")!
const typeOf = (id: string): string => card(id).querySelector("[data-card-type]")!.textContent!.trim()
const catalogOf = (root: HTMLElement): string[] => [...root.querySelectorAll("[data-column-catalog]")].map((select) => select.textContent!.trim())
const choose = async (trigger: Element | null, label: string): Promise<void> => {
  await press(trigger)
  fireEvent.click([...body().querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent?.trim() === label)!)
  await settle()
}

describe("Bibliografía como tabla normal", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("las dos bibliografías se abren como tablas, con su encabezado y la búsqueda en Biblioteca, y sin tocarlas no cambia nada", async () => {
    const plain = await mountForm({ template: officialTemplate() })
    const untouched = JSON.stringify(plain.payload())
    plain.unmount()
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs })

    for (const id of ["f-bibliografia", "f-bibliografia_complementaria"]) {
      expect(typeOf(id)).toBe(TABLE)
      expect(card(id).textContent).not.toContain("Diseño fijo")
      expect(card(id).textContent).not.toContain("Esta tabla conserva")
      const table = editor(id)
      expect(table.querySelector("[data-header-style]")!.getAttribute("aria-checked")).toBe("true")
      expect(table.querySelector<HTMLInputElement>("[data-header-background]")!.value).toBe("#4f81bd")
      expect(table.querySelector<HTMLInputElement>("[data-header-color]")!.value).toBe("#ffffff")
      expect(table.querySelector<HTMLInputElement>("[data-header-size]")!.value).toBe("9")
      expect(table.querySelector("[data-header-bold]")!.getAttribute("aria-checked")).toBe("false")
      expect(table.querySelector("[data-band]")!.getAttribute("aria-checked")).toBe("true")
      expect(table.querySelector("[data-catalog]")!.getAttribute("aria-checked")).toBe("true")
      expect(table.textContent).toContain("Buscar en el catálogo de Biblioteca")
      expect(catalogOf(table)).toEqual(["Autor", "Título", "Año", "Ciudad", "Editorial", "ISBN", "Formato"])
      expect(table.textContent).not.toMatch(/author|publisher|call_number/)
    }

    await pick(buttonIn(editor("f-bibliografia"), "Aplicar cambios")!)
    expect(templateApi.designRepeatableTable).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(untouched)
  })

  it("cambia el estilo y los datos del libro con nombres visibles y manda la búsqueda en las columnas", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs })
    const base = payload()
    const table = editor("f-bibliografia")

    await typeIn(table.querySelector("[data-header-size]"), "10")
    await choose(table.querySelectorAll("[data-column-catalog]")[6]!, "Signatura")
    await pick(buttonIn(table, "Aplicar cambios")!)

    const sent = vi.mocked(templateApi.designRepeatableTable).mock.calls[0]![1]
    expect(sent.header).toEqual({ background: "#4F81BD", color: "#FFFFFF", size: 10, bold: false })
    expect(sent.band).toBe("#E1E9F4")
    expect(sent.columns.map((item) => item.catalog ?? null)).toEqual(["author", "title", "year", "place", "publisher", "isbn", "call_number"])
    expect(sent.extras).toEqual({ rules: books.extras!.rules, list_error: books.extras!.list_error })
    expect(changedFields(base, payload())).toEqual([])
  })

  it("la búsqueda en Biblioteca se apaga y se enciende, y pide al menos una columna", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    await mountForm({ template: officialTemplate(), blockDesigns: designs })
    const table = editor("f-bibliografia")

    await pick(table.querySelector("[data-catalog]")!)
    expect(catalogOf(table)).toEqual([])
    await pick(table.querySelector("[data-catalog]")!)
    for (let index = 0; index < 7; index++) await choose(table.querySelectorAll("[data-column-catalog]")[index]!, "Ninguno")
    const apply = buttonIn(table, "Aplicar cambios")!
    expect(apply.disabled).toBe(false)
    await pick(apply)

    expect(table.textContent).toContain("Elija qué dato del libro va en al menos una columna.")
    expect(templateApi.designRepeatableTable).not.toHaveBeenCalled()
  })
})
