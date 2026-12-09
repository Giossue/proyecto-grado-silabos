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
const HEADING = "Nivel de contribución (resultados de aprendizaje del perfil de egreso de la carrera)"
const text = (key: string, title: string) => ({ key, title, type: "text" as const, max_length: 1000, multiline: true, width: null, required: false })
const contribution: RepeatableTableDesign = {
  kind: "contribucion_perfil", label: "Relación con el perfil de egreso", list: "filas", item: "resultado", min: 4, max: 100, initial: 4, band: null,
  header: { background: null, color: null, size: 9, bold: null, sub_size: 7 },
  columns: [
    text("resultado", "Resultados de aprendizaje de la asignatura"),
    { key: "nivel", title: "Nivel de contribución", type: "choice", options: [{ value: "alta", label: "ALTA (A)" }, { value: "media", label: "MEDIA (M)" }, { value: "baja", label: "BAJA (B)" }], display: "círculo", option_columns: true, heading: HEADING, width: null, required: false },
    text("perfil", "Resultados de aprendizaje que aportan al perfil de egreso de la carrera"),
  ],
  extras: { rules: [] },
}
const designs: Record<string, BlockDesignState> = { contribucion_perfil: { design: contribution, reason: null } }
const designed = (sent: RepeatableTableDesign): DesignedTable => ({
  kind: sent.kind,
  definition: { label: sent.label, props: {}, value: { filas: { type: "array", minItems: 4, maxItems: 100, initial: 4, items: { type: "object", properties: {} } } }, rules: [], layout: [] } as unknown as BlockDefinition,
  design: sent,
  initial: { filas: [{}] },
})

const ID = "f-contribucion_perfil"
const editor = (): HTMLElement => card(ID).querySelector<HTMLElement>("[data-card-table]")!
const headRows = (root: HTMLElement): string[][] => [...root.querySelectorAll("[data-table-preview] thead tr")].map((row) => [...row.querySelectorAll("th")].map((cell) => cell.textContent!.trim()))

describe("Relación con el perfil de egreso como tabla normal", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("se abre como tabla con el encabezado agrupado y las opciones como columnas, y sin tocarla no cambia nada", async () => {
    const plain = await mountForm({ template: officialTemplate() })
    const untouched = JSON.stringify(plain.payload())
    plain.unmount()
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs })

    expect(card(ID).querySelector("[data-card-type]")!.textContent!.trim()).toBe(TABLE)
    expect(card(ID).textContent).not.toContain("Diseño fijo")
    expect(card(ID).textContent).not.toContain("Esta tabla conserva")
    const table = editor()
    expect(table.querySelector("[data-header-style]")!.getAttribute("aria-checked")).toBe("false")
    expect(table.querySelector<HTMLInputElement>("[data-header-size]")!.value).toBe("9")
    expect(table.querySelector<HTMLInputElement>("[data-header-sub-size]")!.value).toBe("7")
    expect(table.querySelector("[data-column-option-columns]")!.getAttribute("aria-checked")).toBe("true")
    expect(table.querySelector<HTMLInputElement>("[data-column-heading]")!.value).toBe(HEADING)
    expect(table.querySelector("[data-column-mark]")!.textContent!.trim()).toBe("Con un círculo")
    expect(table.textContent).toContain("Mostrar las opciones como columnas")
    expect(headRows(table)).toEqual([
      ["Resultados de aprendizaje de la asignatura", HEADING, "Resultados de aprendizaje que aportan al perfil de egreso de la carrera"],
      ["ALTA (A)", "MEDIA (M)", "BAJA (B)"],
    ])

    await pick(buttonIn(table, "Aplicar cambios")!)
    expect(templateApi.designRepeatableTable).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(untouched)
  })

  it("cambia la marca y el encabezado agrupado con nombres visibles", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs })
    const base = payload()
    const table = editor()

    await press(table.querySelector("[data-column-mark]"))
    expect([...body().querySelectorAll('[role="option"]')].map((option) => option.textContent?.trim())).toEqual(["Con una X", "Con un círculo"])
    fireEvent.click([...body().querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent?.trim() === "Con una X")!)
    await settle()
    await typeIn(table.querySelector("[data-column-heading]"), "Nivel")
    await typeIn(table.querySelector("[data-header-sub-size]"), "8")
    await pick(buttonIn(table, "Aplicar cambios")!)

    const sent = vi.mocked(templateApi.designRepeatableTable).mock.calls[0]![1]
    expect(sent.header).toEqual({ background: null, color: null, size: 9, bold: null, sub_size: 8 })
    expect(sent.columns[1]).toEqual({ key: "nivel", title: "Nivel de contribución", type: "choice", width: null, required: false, options: contribution.columns[1]!.options, option_columns: true, heading: "Nivel" })
    expect(sent.columns[0]).toEqual({ key: "resultado", title: "Resultados de aprendizaje de la asignatura", type: "text", width: null, required: false, max_length: 1000, multiline: true })
    expect(changedFields(base, payload())).toEqual([])
  })
})
