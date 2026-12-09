import { fireEvent, render } from "@testing-library/react"
import { createWrapper } from "@/test/render"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import { ApiError } from "@/api/client"
import type { DesignedTable, RepeatableTableDesign, TemplateField } from "@/api/template"
import { TemplateFormTableDesign } from "@/components/domain/configuration/TemplateFormTableDesign"
import { click, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { toast } from "@/lib/toast"
import type { BlockDefinition } from "@silabos/shared/lib/blocks/types"
import { emptyDocument } from "@/types/configuration"

vi.mock("@/api/template", async (original) => ({ ...(await original<typeof templateApi>()), designRepeatableTable: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const books: RepeatableTableDesign = {
  kind: "bibliografia", label: "Bibliografía", list: "libros", item: "libro", min: 1, max: 40, initial: 1, band: null,
  columns: [
    { key: "autor", title: "Autor", type: "text", max_length: 1000, multiline: false, width: null, required: false },
    { key: "titulo", title: "Título", type: "text", max_length: 1000, multiline: false, width: null, required: true },
  ],
  extras: { rules: [], catalog: { list: "libros", map: { title: "titulo" } } },
}
const blockDefinition = (label: string): BlockDefinition => ({ label, props: {}, value: { filas: { type: "array", minItems: 1, maxItems: 10, initial: 2, items: { type: "object", properties: { tema: { type: "string", maxLength: 200, multiline: false } } } } }, rules: [], layout: [] })
const designed = (kind: string, design: RepeatableTableDesign): DesignedTable => ({ kind, definition: blockDefinition(design.label), design, initial: { filas: [{ tema: "" }, { tema: "" }] } })

const field: TemplateField = { id: "f1", key: "f1", label: "Prácticas", quien_llena: "carrera", content: emptyDocument() }
const dialog = () => document.body.querySelector<HTMLElement>("[data-card-table]")
const input = async (selector: string, value: string, index = 0) => {
  fireEvent.change(dialog()!.querySelectorAll<HTMLInputElement>(selector)[index]!, { target: { value } })
  await settle()
}
const mountDesigner = async ({ design = null }: { design?: RepeatableTableDesign | null } = {}) => {
  const applyTable = vi.fn()
  const onCreated = vi.fn()
  const draft = { templateId: "t1", editable: true, applyTable } as unknown as TemplateDraft
  render(<TemplateFormTableDesign draft={draft} field={field} design={design} onCreated={onCreated} />, { wrapper: createWrapper() })
  await settle()
  return { applyTable, onCreated }
}

describe("Tabla repetible en la tarjeta, sin JSON", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("crea una tabla nueva con columnas, tipos y límites de filas, y la muestra en vivo", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent.kind, sent))
    const { applyTable, onCreated } = await mountDesigner()

    await input("[data-table-label]", "Prácticas de laboratorio")
    await input("[data-table-item]", "práctica")
    await input("[data-table-max]", "10")
    await input("[data-table-initial]", "2")
    await input("[data-column-title]", "Tema")
    await input("[data-column-length]", "200")
    await input("[data-column-width]", "180")
    await click(dialog()!.querySelector("[data-column-required]"))
    await click(dialog()!.querySelector("[data-table-add-column]"))
    await input("[data-column-title]", "Horas", 1)

    const preview = dialog()!.querySelector("[data-table-preview]")!
    expect([...preview.querySelectorAll("th")].map((cell) => cell.textContent?.trim())).toEqual(["Tema *", "Horas"])
    expect(preview.querySelectorAll("tbody tr")).toHaveLength(2)
    expect(dialog()!.querySelector("[data-table-limits]")!.textContent).toBe("Entre 1 y 10 filas; el docente usa «Agregar práctica».")

    await click(dialog()!.querySelector("[data-table-apply]"))

    expect(templateApi.designRepeatableTable).toHaveBeenCalledWith("t1", {
      kind: "tabla_practicas_de_laboratorio", new: true, label: "Prácticas de laboratorio", list: "", item: "práctica", min: 1, max: 10, initial: 2, band: null,
      columns: [
        { title: "Tema", type: "text", width: 180, required: true, max_length: 200, multiline: false },
        { title: "Horas", type: "text", width: null, required: false, max_length: 1000, multiline: false },
      ],
    })
    const sent = vi.mocked(templateApi.designRepeatableTable).mock.calls[0]![1]
    expect(applyTable).toHaveBeenCalledWith(designed(sent.kind, sent), field, true)
    expect(onCreated).toHaveBeenCalledTimes(1)
  })

  it("edita columnas y límites de una tabla existente y conserva lo que no muestra", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent.kind, sent))
    const { applyTable, onCreated } = await mountDesigner({ design: books })

    await input("[data-table-max]", "20")
    await input("[data-column-title]", "Autores")
    await click(dialog()!.querySelectorAll("[data-column-remove]")[1])
    await click(dialog()!.querySelector("[data-table-apply]"))

    const sent = vi.mocked(templateApi.designRepeatableTable).mock.calls[0]![1]
    expect(sent).toMatchObject({ kind: "bibliografia", max: 20, extras: books.extras })
    expect(sent).not.toHaveProperty("new")
    expect(sent.columns).toEqual([{ key: "autor", title: "Autores", type: "text", width: null, required: false, max_length: 1000, multiline: false }])
    expect(applyTable).toHaveBeenCalledWith(designed("bibliografia", sent), null, false)
    expect(onCreated).not.toHaveBeenCalled()
  })

  it("las columnas usan los mismos tipos que el resto del editor y un texto de varias líneas se ve como Texto", async () => {
    await mountDesigner({ design: { ...books, columns: [{ ...books.columns[0]!, multiline: true }, ...books.columns.slice(1)] } })

    await press(dialog()!.querySelector("[data-column-type]"))
    expect([...document.body.querySelectorAll('[role="option"]')].map((option) => option.textContent?.trim())).toEqual(["Texto", "Elegir una", "Número"])
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" })
    await settle()

    const cells = [...dialog()!.querySelector("[data-table-preview] tbody tr")!.querySelectorAll("td")].map((cell) => cell.textContent)
    expect(cells).toEqual(["Texto, varias líneas", "Texto"])
  })

  it("sin cambios no pide nada al servidor y avisa que no hay cambios", async () => {
    const { applyTable } = await mountDesigner({ design: books })

    await click(dialog()!.querySelector("[data-table-apply]"))

    expect(templateApi.designRepeatableTable).not.toHaveBeenCalled()
    expect(applyTable).not.toHaveBeenCalled()
    expect(toast.info).toHaveBeenCalledWith("No hay cambios que aplicar")
  })

  it("explica en palabras simples que la búsqueda en biblioteca usa la columna quitada", async () => {
    const withIsbn: RepeatableTableDesign = { ...books, columns: [...books.columns, { key: "isbn", title: "ISBN", type: "text", max_length: 1000, multiline: false, width: null, required: false }], extras: { rules: [], catalog: { list: "libros", map: { title: "titulo", isbn: "isbn" } } } }
    vi.mocked(templateApi.designRepeatableTable).mockRejectedValue(new ApiError("Datos no válidos", 422, { definition: ["blocks.bibliografia.catalog.map.isbn: debe ser una columna de texto de la lista."] }))
    await mountDesigner({ design: withIsbn })

    await click(dialog()!.querySelectorAll("[data-column-remove]")[2])
    await click(dialog()!.querySelector("[data-table-apply]"))

    expect(dialog()!.querySelector("[data-table-designer-error]")!.textContent?.trim()).toBe("La búsqueda en biblioteca usa la columna «ISBN»: no se puede quitar.")
  })

  it("muestra junto a cada dato los errores que da el servidor", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockRejectedValue(new ApiError("Datos no válidos", 422, {
      "columns.0.title": ["Escriba el nombre de la columna."],
      max: ["El máximo de filas no puede ser menor que el mínimo."],
      definition: ["blocks.bibliografia.catalog.map.isbn: debe ser una columna de texto de la lista."],
    }))
    const { applyTable } = await mountDesigner({ design: books })

    await input("[data-column-title]", "")
    await click(dialog()!.querySelector("[data-table-apply]"))

    expect(dialog()!.querySelector("[data-table-column]")!.textContent).toContain("Escriba el nombre de la columna")
    expect(dialog()!.textContent).toContain("El máximo de filas no puede ser menor que el mínimo")
    expect(dialog()!.querySelector("[data-table-designer-error]")!.textContent).toContain("blocks.bibliografia.catalog.map.isbn: debe ser una columna de texto de la lista")
    expect(applyTable).not.toHaveBeenCalled()
  })
})
