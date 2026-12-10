import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { BlockDesignState, DesignedTable, RepeatableTableDesign, TemplateDraftPayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, changedFields, mountForm, officialTemplate, openMenu, pick, typeIn, waitAutoApply } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { FixedTable } from "@silabos/shared/schemas/template"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const FIXED = "Tabla fija (la escribe el admin)"
const DESCRIPTION = "Se imprime igual en todos los sílabos. El docente no la llena."
const ID = "f-indicadores_evaluacion"
const blue = { header: true, background: "#4F81BD", color: "#FFFFFF", align: "center" as const, bold: true, size: 9 }
const official = (zero: boolean, points: string): FixedTable => ({
  when: { variable: "horas_practicas", zero },
  rows: [
    { cells: [{ text: "INDICADORES", width: [200], ...blue }, { text: "PRIMER PARCIAL (PUNTOS)", width: [140], ...blue }] },
    { cells: [{ text: "Aprendizaje en contacto con el docente", background: "#E1E9F4" }, { text: points, background: "#E1E9F4", align: "center" }] },
  ],
})
const evaluation: RepeatableTableDesign = {
  kind: "evaluacion", label: "Indicadores de evaluación por parcial", shape: "fixed", tables: [official(false, "2.5 PUNTOS"), official(true, "3.5 PUNTOS")], columns: [],
} as unknown as RepeatableTableDesign
const designs: Record<string, BlockDesignState> = { evaluacion: { design: evaluation, reason: null } }
const variables = [
  { key: "horas_practicas", label: "Horas prácticas", sample: "48" },
  { key: "horas_docencia", label: "Horas de docencia", sample: "64" },
]
const designed = (sent: RepeatableTableDesign): DesignedTable => ({
  kind: sent.kind,
  definition: { label: sent.label, props: {}, value: {}, rules: [], layout: [] } as unknown as BlockDefinition,
  design: sent,
  initial: {},
})

const typeOf = (id: string): string => card(id).querySelector("[data-card-type]")!.textContent!.trim()
const editor = (id: string): HTMLElement => card(id).querySelector<HTMLElement>("[data-card-table]")!
const cellAt = (root: ParentNode, key: string): HTMLElement => root.querySelector<HTMLElement>(`[data-cell="${key}"]`)!
const control = (root: ParentNode, label: string): HTMLElement => {
  const found = [...root.querySelectorAll("label")].find((item) => item.textContent?.trim() === label)
  expect(found, label).toBeTruthy()
  return root.querySelector<HTMLElement>(`[id="${found!.htmlFor}"]`)!
}
const choose = async (element: HTMLElement, value: string): Promise<void> => {
  fireEvent.change(element, { target: { value } })
  await settle()
}
const contentOf = (payload: TemplateDraftPayload, key: string) => payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)!.content

describe("Tabla fija (la escribe el admin)", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("los indicadores de evaluación se abren como tabla fija, con sus dos tablas y su condición, y sin tocarlos no cambia nada", async () => {
    const plain = await mountForm({ template: officialTemplate(), variables })
    const untouched = JSON.stringify(plain.payload())
    expect(typeOf(ID)).toBe("Diseño fijo")
    plain.unmount()
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs, variables })

    expect(typeOf(ID)).toBe(FIXED)
    expect(card(ID).textContent).not.toContain("Diseño fijo")
    expect(card(ID).textContent).not.toContain("Esta tabla conserva")
    expect(card(ID).querySelector("[data-card-description]")).toBeNull()
    expect(card(ID).textContent).not.toContain(DESCRIPTION)
    expect(editor(ID).querySelector("input, select, textarea, table")!.getAttribute("role")).toBe("grid")
    const tables = [...editor(ID).querySelectorAll<HTMLElement>("[data-fixed-table]")]
    expect(tables).toHaveLength(2)
    expect(tables.map((table) => table.querySelector("input, select, textarea, table")!.getAttribute("role"))).toEqual(["grid", "grid"])
    expect(editor(ID).querySelector("[data-cell-panel], [data-table-options]")).toBeNull()
    const conditions: Array<[string, string]> = []
    for (const table of tables) {
      await pick(cellAt(table, "0.0"))
      const options = table.querySelector<HTMLElement>("[data-cell-panel] [data-table-options]")!
      expect(options.querySelector("p")!.textContent).toBe("Tabla")
      conditions.push([(options.querySelector("[data-fixed-condition]") as HTMLSelectElement).value, (options.querySelector("[data-fixed-test]") as HTMLSelectElement).selectedOptions[0]!.textContent!])
    }
    expect(conditions).toEqual([["horas_practicas", "no es cero"], ["horas_practicas", "es cero"]])
    expect(cellAt(tables[0]!, "0.0").tagName).toBe("TH")
    expect(cellAt(tables[0]!, "0.0").textContent).toBe("INDICADORES")
    expect(cellAt(tables[1]!, "1.1").textContent).toBe("3.5 PUNTOS")

    await waitAutoApply()
    expect(templateApi.designRepeatableTable).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(untouched)
  })

  it("cambia una celda con su estilo y manda la tabla al aplicar", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs, variables })
    const base = payload()
    const first = editor(ID).querySelector<HTMLElement>('[data-fixed-table="0"]')!

    await pick(cellAt(first, "1.1"))
    await typeIn(control(first, "Texto de la celda"), "3.0 PUNTOS")
    await pick(first.querySelector<HTMLElement>("[data-cell-header]")!)
    await typeIn(first.querySelector("[data-cell-size]"), "10")
    await waitAutoApply()

    const sent = vi.mocked(templateApi.designRepeatableTable).mock.calls[0]![1]
    expect(sent).toEqual({ ...evaluation, tables: [{ ...official(false, "2.5 PUNTOS"), rows: [official(false, "").rows[0]!, { cells: [official(false, "").rows[1]!.cells[0]!, { text: "3.0 PUNTOS", header: true, background: "#E1E9F4", align: "center", size: 10 }] }] }, official(true, "3.5 PUNTOS")] })
    expect(changedFields(base, payload())).toEqual([])
  })

  it("una pregunta pasa a tabla fija desde el menú de tipos: celdas combinadas, un dato del sistema y «Mostrar solo si»", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs, variables })
    const base = payload()

    await openMenu(card("f-habilidades_blandas").querySelector("[data-card-type]"))
    fireEvent.click([...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((entry) => entry.textContent?.trim() === FIXED)!)
    await settle()
    expect(typeOf("f-habilidades_blandas")).toBe(FIXED)
    const table = editor("f-habilidades_blandas")
    expect(table.querySelector("[data-table-label]")).toBeNull()

    await pick(cellAt(table, "0.0"))
    await typeIn(table.querySelector("[data-cell-panel] [data-table-options] [data-table-label]"), "Horas")
    await typeIn(control(table, "Texto de la celda"), "HORAS")
    await pick(buttonIn(table, "Combinar a la derecha")!)
    await pick(cellAt(table, "1.1"))
    await choose(control(table, "Tipo de celda"), "variable")
    await choose(control(table, "Dato del sistema"), "horas_practicas")
    await choose(table.querySelector<HTMLElement>("[data-fixed-condition]")!, "horas_practicas")
    await choose(table.querySelector<HTMLElement>("[data-fixed-test]")!, "zero:false")
    const insert = buttonIn(table, "Insertar tabla")!
    expect(insert.disabled).toBe(false)
    await pick(insert)

    expect(templateApi.designRepeatableTable).toHaveBeenCalledWith("oficial", {
      kind: "tabla_horas", new: true, label: "Horas", shape: "fixed", columns: [],
      tables: [{ when: { variable: "horas_practicas", zero: false }, rows: [{ cells: [{ text: "HORAS", header: true, colspan: 2 }] }, { cells: [{ text: "" }, { variable: "horas_practicas" }] }] }],
    })
    const created = payload()
    expect(changedFields(base, created)).toEqual(["habilidades_blandas"])
    expect(contentOf(created, "habilidades_blandas")).toEqual({ type: "doc", content: [{ type: "documentBlock", attrs: { kind: "tabla_horas", props: {}, value: {} } }] })
  })

  it("muestra junto a la celda el problema que devuelve el servidor", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockRejectedValue(new (await import("@/api/client")).ApiError("Revise la tabla.", 422, { "tables.0.rows.1.cells.0.background": ["Elija un color válido para el fondo de la celda."] }))
    await mountForm({ template: officialTemplate(), blockDesigns: designs, variables })
    const first = editor(ID).querySelector<HTMLElement>('[data-fixed-table="0"]')!
    await pick(cellAt(first, "1.0"))
    await typeIn(control(first, "Texto de la celda"), "Otro")
    await waitAutoApply()

    expect(cellAt(first, "1.0").getAttribute("aria-invalid")).toBe("true")
    expect(first.textContent).toContain("Elija un color válido para el fondo de la celda")
  })
})
