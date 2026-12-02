import { readFileSync } from "node:fs"
import path from "node:path"
import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import { ApiError } from "@/api/client"
import type { AppliedTableCode, TemplatePayload } from "@/api/template"
import { body, click, mountBuilder, selectField, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import type { JsonSchema } from "@/lib/templateCode"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { emptyDocument } from "@/types/configuration"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateBlockCode: vi.fn(),
  applyTemplateBlockCode: vi.fn(),
  getTemplateSchema: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
}))
vi.mock("@/components/domain/configuration/TemplateCodeEditor", () => ({
  TemplateCodeEditor: ({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) => (
    <textarea aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}))

type Template = NonNullable<TemplatePayload["template"]>
type Json = Record<string, unknown>
const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const schema = JSON.parse(readFileSync(path.join(folder, "plantilla.schema.json"), "utf8")) as JsonSchema
const official = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { tablas: Record<string, Json>; colores: Json; estilos: Json }
const catalog = { colores: official.colores, estilos: official.estilos }
const LIST_KINDS = ["objetivos_especificos", "resultados_aprendizaje"]
const KINDS = Object.keys(official.tablas)
const GRID_KINDS = KINDS.filter((kind) => !LIST_KINDS.includes(kind))
const blocks = (definition as unknown as TemplateDefinitionPayload).blocks
const blockNode = (kind: string) => ({ type: "documentBlock", attrs: { kind, props: {}, value: {} } })
const variables = [{ key: "nombre_facultad", label: "Nombre de la facultad", sample: "Facultad" }, { key: "nombre_carrera", label: "Nombre de la carrera", sample: "Carrera" }]
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "plan", title: "Planificación", orientation: "portrait", fields: [
    ...KINDS.map((kind) => ({ id: `f-${kind}`, key: `campo_${kind}`, label: kind, quien_llena: "carrera" as const, content: { type: "doc", content: [blockNode(kind)] } })),
    { id: "f-nota", key: "nota", label: "Nota", quien_llena: "carrera" as const, content: emptyDocument() },
  ] }],
}

const panel = (): HTMLElement => body().querySelector<HTMLElement>("[data-layout-designer]")!
const grid = (): HTMLTableElement => panel().querySelector<HTMLTableElement>('table[role="grid"]')!
const cell = (key: string): HTMLElement => {
  const found = grid().querySelector<HTMLElement>(`[data-cell="${key}"]`)
  expect(found, key).toBeTruthy()
  return found!
}
const rowCells = (row: number): HTMLElement[] => [...grid().querySelectorAll<HTMLElement>(`[data-cell^="${row}."]`)]
const labelled = <T extends HTMLElement = HTMLSelectElement>(label: string): T => {
  const found = panel().querySelector<T>(`[aria-label="${label}"]`) ?? [...panel().querySelectorAll<HTMLLabelElement>("label")].find((item) => item.textContent?.trim() === label)?.control as T | undefined
  expect(found, label).toBeTruthy()
  return found!
}
const button = (label: string): HTMLButtonElement => {
  const found = [...panel().querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label)
  expect(found, label).toBeTruthy()
  return found!
}
const change = async (label: string, value: string): Promise<void> => {
  fireEvent.change(labelled(label), { target: { value } })
  await settle()
}
const openTab = async (name: string): Promise<void> => {
  const tab = [...body().querySelectorAll<HTMLElement>('[role="tab"]')].find((item) => item.textContent?.trim() === name)
  expect(tab, name).toBeTruthy()
  fireEvent.mouseDown(tab!)
  await settle()
}
const openDesigner = async (kind: string): Promise<void> => {
  await selectField(`f-${kind}`)
  await openTab("Diseño de tabla")
}
const pick = async (key: string): Promise<void> => click(cell(key))
const apply = async (): Promise<void> => click(panel().querySelector("[data-layout-apply]"))
const sent = (): Json => vi.mocked(templateApi.applyTemplateBlockCode).mock.calls[0]![3] as Json
const sentRows = (): Json[] => ((sent()["diseño"] as Json[])[0]!.filas as Json[])
const rowsOf = (code: Json): Json[] => ((code["diseño"] as Json[])[0]!.filas as Json[])
const applied = (kind: string, block: BlockDefinition = blocks.bibliografia as BlockDefinition): AppliedTableCode => ({ kind, definition: block, fields: [], changed: true })

describe("TemplateVisualBuilder: pestaña «Diseño de tabla»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async (_id, _draft, target) => ({ code: "table" in target ? structuredClone(official.tablas[target.table]) : { clave: "plan", titulo: "Planificación", campos: [] }, catalog }))
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("abre el punto 9 como se imprime: dos filas de encabezado combinadas y la fila que se repite con sus celdas", async () => {
    await mountBuilder({ template, variables })
    await openDesigner("contribucion_perfil")

    expect(templateApi.getTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "contribucion_perfil" })
    const head = rowCells(0)
    expect(head.map((item) => item.tagName)).toEqual(["TH", "TH", "TH"])
    expect(head.map((item) => [item.getAttribute("rowspan") ?? "1", item.getAttribute("colspan") ?? "1"])).toEqual([["2", "1"], ["1", "3"], ["2", "1"]])
    expect(head[1]!.textContent).toContain("Nivel de contribución (resultados de aprendizaje del perfil de egreso de la carrera)")
    expect(rowCells(1).map((item) => item.textContent?.trim())).toEqual(["ALTA (A)", "MEDIA (M)", "BAJA (B)"])
    expect(rowCells(2).map((item) => item.getAttribute("data-kind"))).toEqual(["campo", "opcion", "opcion", "opcion", "campo"])
    expect(cell("2.0").textContent).toContain("Resultados de aprendizaje de la asignatura")
    expect(cell("2.1").textContent).toContain("ALTA (A)")
    expect(grid().querySelector('[data-row="2"]')?.textContent).toContain("Se repite por «filas»")
    await pick("2.1")
    expect(labelled("Tipo de celda").value).toBe("opcion")
    expect(labelled("Campo").value).toBe("nivel")
    expect(labelled("Opción").value).toBe("alta")
    expect([...labelled("Opción").options].map((option) => option.textContent)).toEqual(["ALTA (A)", "MEDIA (M)", "BAJA (B)"])
    expect(labelled("Se repite por").value).toBe("filas")
  })

  it("cambiar el tipo y el dato de una celda lo manda por «draft/block» y cambia el borrador y la hoja", async () => {
    const block = structuredClone(blocks.bibliografia) as unknown as Json
    const header = JSON.stringify(block.layout).replace('"text":"Autor"', '"text":"Autores"')
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied("bibliografia", { ...(block as unknown as BlockDefinition), layout: JSON.parse(header) }) })
    const { payload } = await mountBuilder({ template, variables })
    await openDesigner("bibliografia")
    await pick("0.0")
    await change("Texto de la celda", "Autores")
    expect(cell("0.0").textContent?.trim()).toBe("Autores")
    await pick("1.1")
    await change("Campo", "anio")
    expect(cell("1.1").textContent).toContain("Año")
    await change("Tipo de celda", "numeracion")
    expect(cell("1.1").getAttribute("data-kind")).toBe("numeracion")
    await apply()

    const expected = structuredClone(official.tablas.bibliografia!)
    rowsOf(expected)[0]!.celdas = (rowsOf(expected)[0]!.celdas as Json[]).map((item, index) => (index === 0 ? { ...item, texto: "Autores" } : item))
    ;(rowsOf(expected)[1]!.celdas as Json[])[1] = { numeracion: true }
    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "bibliografia" }, expected, catalog)
    expect(payload().block_code).toHaveProperty("bibliografia")
    expect(JSON.stringify(templateRuntime().definition?.blocks.bibliografia?.layout)).toContain("Autores")
    expect(body().querySelector('[data-block][data-kind="bibliografia"]')?.textContent).toContain("Autores")
    expect(body().querySelector("[data-unsaved]")).not.toBeNull()
  })

  it("abre la bibliografía con su encabezado azul y sus filas alternas, y al cambiar un título conserva esos estilos", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied("bibliografia") })
    await mountBuilder({ template, variables })
    await openDesigner("bibliografia")
    const header = (rowsOf(official.tablas.bibliografia!)[0]!.celdas as Json[])[0]!
    expect((official.estilos as Record<string, Json>)[header.estilo as string]).toMatchObject({ fondo: "azul", color_texto_celda: "blanco", "tamaño_texto": 9 })
    expect(rowCells(0).map((item) => item.tagName)).toEqual(Array(7).fill("TH"))
    await pick("0.1")
    expect(labelled("Estilo").value).toBe(header.estilo)
    await pick("1.0")
    expect(labelled("Se repite por").value).toBe("libros")
    expect(labelled("Color alterno").value).toBe("azul_muy_claro")
    await pick("0.1")
    await change("Texto de la celda", "Título de la obra")
    await apply()

    const expected = structuredClone(official.tablas.bibliografia!)
    ;(rowsOf(expected)[0]!.celdas as Json[])[1]!.texto = "Título de la obra"
    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "bibliografia" }, expected, catalog)
  })

  it("pone el texto de una celda en vertical desde sus herramientas", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied("contribucion_perfil") })
    await mountBuilder({ template, variables })
    await openDesigner("contribucion_perfil")
    await pick("0.0")
    expect(labelled("Orientación del texto").value).toBe("")
    await change("Orientación del texto", "vertical")
    await apply()

    expect((sentRows()[0]!.celdas as Json[])[0]).toMatchObject({ texto: "Resultados de aprendizaje de la asignatura", orientacion_texto: "vertical" })
  })

  it("combinar dos celdas del encabezado y separarlas vuelve a la tabla original", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied("contribucion_perfil") })
    const { payload } = await mountBuilder({ template, variables })
    await openDesigner("contribucion_perfil")
    const before = JSON.stringify(payload())
    await pick("1.0")
    await click(button("Combinar a la derecha"))
    expect(rowCells(1)).toHaveLength(2)
    expect(cell("1.0").getAttribute("colspan")).toBe("2")
    await click(button("Separar celdas"))
    expect(rowCells(1).map((item) => item.textContent?.trim())).toEqual(["ALTA (A)", "", "BAJA (B)"])
    await pick("1.1")
    await change("Texto de la celda", "MEDIA (M)")
    await apply()
    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(before)

    await pick("1.0")
    await click(button("Combinar a la derecha"))
    await apply()
    expect((sentRows()[1]!.celdas as Json[])).toEqual([{ texto: "ALTA (A)", estilo: "encabezado_tamaño_7", columnas_combinadas: 2 }, { texto: "BAJA (B)", estilo: "encabezado_tamaño_7" }])
    expect(payload().block_code).toHaveProperty("contribucion_perfil")
  })

  it("mover una columna cambia solo el orden del diseño, nunca el de los datos", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied("contribucion_perfil") })
    const { payload } = await mountBuilder({ template, variables })
    await openDesigner("contribucion_perfil")
    await pick("2.1")
    await click(button("Mover columna a la derecha"))
    await apply()

    expect((sentRows()[2]!.celdas as Json[]).map((item) => item.opcion ?? item.campo)).toEqual(["resultado", "media", "alta", "baja", "perfil"])
    expect(JSON.stringify(sent().campos)).toBe(JSON.stringify(official.tablas.contribucion_perfil!.campos))
    expect(payload().block_code).toHaveProperty("contribucion_perfil")
  })


  it("agregar una columna a la fila que se repite, ligada a un dato, agrega la columna y su encabezado", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied("contribucion_perfil") })
    await mountBuilder({ template, variables })
    await openDesigner("contribucion_perfil")
    await pick("2.4")
    await click(button("Columna a la derecha"))
    expect(rowCells(2)).toHaveLength(6)
    await pick("2.5")
    await change("Tipo de celda", "campo")
    await change("Campo", "resultado")
    await pick("0.3")
    await change("Texto de la celda", "Observación")
    await apply()

    const rows = sentRows()
    expect((rows[2]!.celdas as Json[]).at(-1)).toEqual({ campo: "resultado" })
    expect(rows[2]!.repetir_por).toBe("filas")
    expect((rows[0]!.celdas as Json[]).at(-1)).toEqual({ texto: "Observación", estilo: "encabezado_tamaño_9", filas_combinadas: 2 })
    expect(rows[1]!.celdas).toEqual(rowsOf(official.tablas.contribucion_perfil!)[1]!.celdas)
  })

  it("un diseño inválido muestra el error en español junto a la celda y deja el borrador igual", async () => {
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async () => {
      const code = structuredClone(official.tablas.contribucion_perfil!)
      ;(rowsOf(code)[2]!.celdas as Json[])[0] = { campo: "resultadx" }
      return { code, catalog }
    })
    vi.mocked(templateApi.applyTemplateBlockCode).mockRejectedValue(new ApiError("Datos inválidos", 422, { definition: ["tablas.contribucion_perfil.diseño: «resultadx» no es un dato del valor del bloque."] }))
    const { payload } = await mountBuilder({ template, variables })
    await openDesigner("contribucion_perfil")
    const before = JSON.stringify(payload())
    await pick("2.0")
    expect([...labelled("Campo").options].find((option) => option.selected)?.textContent).toContain("no está en los datos")
    await pick("0.0")
    await change("Texto de la celda", "Resultados")
    await apply()

    expect(cell("2.0").getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(cell("2.0"))
    expect(panel().querySelector("[data-cell-errors]")?.textContent).toContain("«resultadx» no es un dato del valor del bloque")
    expect(panel().querySelector("[data-layout-errors]")?.textContent).toContain("La tabla tiene errores y el borrador no cambió")
    expect(JSON.stringify(payload())).toBe(before)
  })

  it.each(LIST_KINDS)("«%s» se imprime como lista con viñetas y el diseñador manda a «Código»", async (kind) => {
    await mountBuilder({ template, variables })
    await openDesigner(kind)
    expect(panel().querySelector('table[role="grid"]')).toBeNull()
    expect(panel().querySelector("[data-layout-empty]")?.textContent).toContain("Cámbiela en «Código»")
  })

  it.each(GRID_KINDS)("ida y vuelta: abrir «%s» en el diseñador y aplicar sin cambios deja el borrador idéntico", async (kind) => {
    const { payload } = await mountBuilder({ template, variables })
    await openDesigner(kind)
    const before = JSON.stringify(payload())
    expect(grid()).toBeTruthy()
    await pick("0.0")
    await apply()

    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(before)
    expect(body().querySelector("[data-unsaved]")).toBeNull()
  })

  it("las teclas de flecha mueven la celda elegida y Enter edita su texto", async () => {
    await mountBuilder({ template, variables })
    await openDesigner("contribucion_perfil")
    await pick("0.0")
    fireEvent.keyDown(cell("0.0"), { key: "ArrowRight" })
    await settle()
    expect(document.activeElement).toBe(cell("0.1"))
    fireEvent.keyDown(cell("0.1"), { key: "ArrowDown" })
    await settle()
    expect(document.activeElement).toBe(cell("1.0"))
    expect(cell("1.0").getAttribute("aria-selected")).toBe("true")
    fireEvent.keyDown(cell("1.0"), { key: "Enter" })
    await settle()
    expect(document.activeElement).toBe(labelled<HTMLInputElement>("Texto de la celda"))
  })

  it("marca una fila como repetida por una lista del bloque y le pone color alterno", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied("unidades") })
    await mountBuilder({ template, variables })
    await openDesigner("unidades")
    expect(panel().textContent).toContain("Se repite por «unidades»")
    await pick("5.0")
    expect(labelled("Se repite por").value).toBe("semanas")
    expect(labelled("Color alterno").value).toBe("azul_muy_claro")
    await change("Color alterno", "")
    await apply()
    const table = ((sent()["diseño"] as Json[])[0]!.contenido as Json[])[0]!
    const original = (((official.tablas.unidades!["diseño"] as Json[])[0]!.contenido as Json[])[0]!.filas as Json[])[5]!
    expect((table.filas as Json[])[5]).toEqual({ repetir_por: "semanas", celdas: original.celdas })
  })

  it("una celda con texto y datos juntos se muestra y se cambia en «Código»", async () => {
    await mountBuilder({ template, variables })
    await openDesigner("identificacion")
    await pick("0.0")
    expect(cell("0.0").textContent).toContain("FACULTAD:")
    expect(panel().textContent).toContain("Esta celda junta texto y datos")
    await click(button("Editar en Código"))
    expect(body().querySelector("[data-block-code]")?.closest('[data-state="active"]')).not.toBeNull()
  })

  it("«Propiedades» y «Código» siguen en la cinta junto al diseñador", async () => {
    await mountBuilder({ template, variables })
    await selectField("f-unidades")
    const tabs = [...body().querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim())
    expect(tabs.slice(tabs.indexOf("Propiedades"), tabs.indexOf("Propiedades") + 3)).toEqual(["Propiedades", "Diseño de tabla", "Código"])
    await openTab("Propiedades")
    expect(body().querySelector("[data-block-properties]")?.closest('[data-state="active"]')).not.toBeNull()
    await openTab("Código")
    expect(body().querySelector("[data-block-code]")?.closest('[data-state="active"]')).not.toBeNull()
  })
})
