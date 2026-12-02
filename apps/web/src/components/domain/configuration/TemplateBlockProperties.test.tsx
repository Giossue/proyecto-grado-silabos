import { readFileSync } from "node:fs"
import path from "node:path"
import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import { ApiError } from "@/api/client"
import type { AppliedTableCode, TemplatePayload } from "@/api/template"
import { body, byText, click, mountBuilder, selectField, settle } from "@/components/domain/configuration/templateBuilderTesting"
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
const KINDS = Object.keys(official.tablas)
const unitsBlock = (definition as unknown as TemplateDefinitionPayload).blocks.unidades as BlockDefinition
const blockNode = (kind: string) => ({ type: "documentBlock", attrs: { kind, props: {}, value: {} } })
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "plan", title: "Planificación", orientation: "portrait", fields: [
    ...KINDS.map((kind) => ({ id: `f-${kind}`, key: `campo_${kind}`, label: kind, quien_llena: "carrera" as const, content: { type: "doc", content: [blockNode(kind)] } })),
    { id: "f-nota", key: "nota", label: "Nota", quien_llena: "carrera" as const, content: emptyDocument() },
  ] }],
}

const panel = (): HTMLElement => body().querySelector<HTMLElement>("[data-block-properties]")!
const at = (dotted: string): HTMLElement => {
  const element = panel().querySelector<HTMLElement>(`[data-path="${dotted}"]`)
  expect(element, dotted).toBeTruthy()
  return element!
}
const control = <T extends HTMLElement = HTMLInputElement>(dotted: string): T => at(dotted).querySelector<T>("input, select, textarea, button[role=switch], button[role=checkbox]")!
const change = async (dotted: string, value: string): Promise<void> => {
  fireEvent.change(control(dotted), { target: { value } })
  await settle()
}
const openTab = async (name: string): Promise<void> => {
  const tab = [...body().querySelectorAll<HTMLElement>('[role="tab"]')].find((item) => item.textContent?.trim() === name)
  expect(tab, name).toBeTruthy()
  fireEvent.mouseDown(tab!)
  await settle()
}
const openProperties = async (kind: string): Promise<void> => {
  await selectField(`f-${kind}`)
  await openTab("Propiedades")
}
const apply = async (): Promise<void> => click(panel().querySelector("[data-properties-apply]"))
const sent = (): Json => vi.mocked(templateApi.applyTemplateBlockCode).mock.calls[0]![3] as Json
const edited = (kind: string, change: (code: Json) => void): Json => {
  const code = structuredClone(official.tablas[kind]!)
  change(code)
  return code
}
const appliedTable = (kind: string, label: string): AppliedTableCode => ({ kind, definition: { ...unitsBlock, label }, fields: [], changed: true })
const fields = (code: Json, ...keys: string[]): Json => keys.reduce<Json>((node, key) => node[key] as Json, code)

describe("TemplateVisualBuilder: pestaña «Propiedades» de una tabla", () => {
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

  it("al elegir unidades muestra sus datos con sus tipos, generados desde el esquema", async () => {
    await mountBuilder({ template })
    await openProperties("unidades")

    expect(templateApi.getTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "unidades" })
    expect(control("titulo").value).toBe("Distribución y planificación de las unidades")
    expect(control<HTMLSelectElement>("campos.unidades.tipo").value).toBe("lista")
    expect(control<HTMLSelectElement>("campos.unidades.campos.nombre.tipo").value).toBe("texto")
    expect(control<HTMLSelectElement>("campos.unidades.campos.resultado.tipo").value).toBe("texto largo")
    expect(control<HTMLSelectElement>("campos.unidades.campos.semanas.campos.semana.tipo").value).toBe("número")
    expect(control<HTMLSelectElement>("campos.unidades.campos.semanas.campos.acd_h.tipo").value).toBe("horas")
    expect(control("campos.unidades.minimo").value).toBe("1")
    expect(control("campos.unidades.maximo").value).toBe("8")
    expect(control("campos.unidades.campos.semanas.campos.semana.numerar").getAttribute("aria-checked")).toBe("true")
    expect(at("campos.unidades.minimo").textContent).toContain("Filas mínimas")
    expect(at("campos.unidades.campos.nombre").textContent).toContain("nombre")
    expect(control("campos.unidades.minimo").labels?.[0]?.textContent).toContain("Mínimo")
  })

  it("cambiar el título de una columna lo manda por «draft/block» y cambia el borrador y la hoja, sin cambiar la clave", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("unidades", "Unidades de estudio") })
    const { payload } = await mountBuilder({ template })
    await openProperties("unidades")
    await change("campos.unidades.campos.nombre.titulo", "Unidad de estudio")
    await apply()

    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "unidades" }, edited("unidades", (code) => {
      fields(code, "campos", "unidades", "campos", "nombre").titulo = "Unidad de estudio"
    }), catalog)
    expect(Object.keys(fields(sent(), "campos", "unidades", "campos"))).toEqual(Object.keys(fields(official.tablas.unidades!, "campos", "unidades", "campos")))
    expect(payload().block_code).toEqual({ unidades: appliedTable("unidades", "Unidades de estudio").definition })
    expect(templateRuntime().definition?.blocks.unidades?.label).toBe("Unidades de estudio")
    expect(body().querySelector("[data-unsaved]")).not.toBeNull()
  })

  it("abre la bibliografía con sus columnas y, al cambiar un título, manda su diseño con los colores sin tocar", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("bibliografia", "Bibliografía") })
    await mountBuilder({ template })
    await openProperties("bibliografia")
    await change("campos.libros.campos.autor.titulo", "Autores")
    await apply()

    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "bibliografia" }, edited("bibliografia", (code) => {
      fields(code, "campos", "libros", "campos", "autor").titulo = "Autores"
    }), catalog)
    expect(JSON.stringify(sent()["diseño"])).toBe(JSON.stringify(official.tablas.bibliografia!["diseño"]))
  })

  it("agregar y renombrar opciones del nivel de contribución conserva las claves", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("contribucion_perfil", "Relación") })
    await mountBuilder({ template })
    await openProperties("contribucion_perfil")
    await change("campos.filas.campos.nivel.opciones.0", "ALTA")
    await click(at("campos.filas.campos.nivel.opciones").querySelector("[data-option-add]"))
    await change("campos.filas.campos.nivel.opciones.3", "NULA (N)")
    await apply()

    const options = fields(sent(), "campos", "filas", "campos", "nivel", "opciones")
    expect(options).toEqual({ alta: "ALTA", media: "MEDIA (M)", baja: "BAJA (B)", opcion_1: "NULA (N)" })
  })

  it("un valor inválido muestra el error en español junto a su control y deja el borrador igual", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockRejectedValue(new ApiError("Datos inválidos", 422, { definition: ["tablas.unidades.campos.unidades.maximo: debe ser un número entero entre 9 y 100."] }))
    const { payload } = await mountBuilder({ template })
    await openProperties("unidades")
    const before = JSON.stringify(payload())
    await change("campos.unidades.minimo", "9")
    await apply()

    expect(fields(sent(), "campos", "unidades").minimo).toBe(9)
    expect(at("campos.unidades.maximo").textContent).toContain("tablas.unidades.campos.unidades.maximo: debe ser un número entero entre 9 y 100")
    expect(control("campos.unidades.maximo").getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(control("campos.unidades.maximo"))
    expect(JSON.stringify(payload())).toBe(before)
    expect(templateRuntime().definition?.blocks.unidades?.label).toBe(unitsBlock.label)
  })

  it("marcar una regla del catálogo la agrega a la tabla", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("unidades", "Unidades") })
    const { payload } = await mountBuilder({ template })
    await openProperties("unidades")
    expect(control("reglas.unidades_sin_nombre").getAttribute("aria-checked")).toBe("true")
    expect(control("reglas.semanas_maximas").getAttribute("aria-checked")).toBe("false")
    await click(control("reglas.semanas_maximas"))
    await click(control("reglas.horas_unidades_no_coinciden"))
    await apply()

    expect(sent().reglas).toEqual(["unidades_sin_nombre", "unidades_sin_semanas", "semanas_maximas"])
    expect(payload().block_code).toHaveProperty("unidades")
  })

  it("una propiedad del esquema que la pantalla no conoce aparece sola, y si es compleja se edita en «Código»", async () => {
    const extended = structuredClone(schema)
    const text = (extended.$defs as Record<string, JsonSchema>).datoTexto!
    ;(text.properties as Record<string, unknown>).ancho = { type: "integer", description: "Ancho de la columna." }
    ;(text.properties as Record<string, unknown>).formato = { type: "object", properties: { negrita: { type: "boolean" } }, description: "Formato del texto." }
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(extended)
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async (_id, _draft, target) => ({ code: edited("unidades", (code) => {
      fields(code, "campos", "unidades", "campos", "nombre").formato = { negrita: true }
    }), catalog: target ? catalog : catalog }))
    await mountBuilder({ template })
    await openProperties("unidades")

    expect(at("campos.unidades.campos.nombre.ancho").textContent).toContain("Ancho de la columna")
    expect(control("campos.unidades.campos.nombre.ancho").type).toBe("number")
    expect(panel().querySelector('[data-path="campos.unidades.campos.resultado.formato"]')).toBeNull()
    const button = at("campos.unidades.campos.nombre.formato").querySelector("button")!
    expect(button.textContent).toContain("Editar en Código")
    await click(button)
    expect(body().querySelector("[data-block-code]")?.closest('[data-state="active"]')).not.toBeNull()
    expect(body().querySelector<HTMLSelectElement>("[data-code-target]")?.value).toBe("table:unidades")
  })

  it("quitar una opción con valores de los docentes pasa por la revisión de impacto antes de guardar", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("contribucion_perfil", "Relación") })
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: true, in_progress: 2, keep: 1, lose: 1, back_to_draft: 0, careers: [] })
    await mountBuilder({ template })
    await openProperties("contribucion_perfil")
    await click(at("campos.filas.campos.nivel.opciones.2").querySelector("[data-option-remove]"))
    await apply()
    expect(fields(sent(), "campos", "filas", "campos", "nivel", "opciones")).toEqual({ alta: "ALTA (A)", media: "MEDIA (M)" })
    await click(byText("button", "Guardar"))

    expect(templateApi.getTemplateDraftImpact).toHaveBeenCalledWith("t1", expect.objectContaining({ block_code: { contribucion_perfil: expect.anything() } }))
    expect(templateApi.importTemplateJson).not.toHaveBeenCalled()
    expect(body().querySelector("[data-impact-lines]")?.textContent).toContain("1 sílabo pierde lo escrito")
    await click([...body().querySelectorAll<HTMLElement>('[role="dialog"] button')].find((button) => button.textContent?.trim() === "Guardar"))
    expect(templateApi.importTemplateJson).toHaveBeenCalledWith("t1", expect.objectContaining({ block_code: { contribucion_perfil: appliedTable("contribucion_perfil", "Relación").definition } }))
    expect(vi.mocked(templateApi.getTemplateDraftImpact).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(templateApi.importTemplateJson).mock.invocationCallOrder[0]!)
  })

  it.each(KINDS)("ida y vuelta: abrir «%s», no cambiar nada y aplicar deja el borrador idéntico", async (kind) => {
    const { payload } = await mountBuilder({ template })
    await openProperties(kind)
    const before = JSON.stringify(payload())
    await change("titulo", "Otro título")
    await change("titulo", String(official.tablas[kind]!.titulo))
    await apply()

    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(before)
    expect(body().querySelector("[data-unsaved]")).toBeNull()
  })

  it("«Código» sigue igual: muestra y aplica el JSON de la misma tabla", async () => {
    const changed = { ...structuredClone(official.tablas.unidades!), titulo: "Unidades en código" }
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("unidades", "Unidades en código") })
    const { payload } = await mountBuilder({ template })
    await openProperties("unidades")
    await openTab("Código")
    fireEvent.change(body().querySelector<HTMLTextAreaElement>("[data-block-code] textarea")!, { target: { value: JSON.stringify(changed) } })
    await settle()
    await click(body().querySelector("[data-code-apply]"))

    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "unidades" }, changed, catalog)
    expect(payload().block_code).toEqual({ unidades: appliedTable("unidades", "Unidades en código").definition })
  })

  it("una sección elegida no ofrece «Propiedades»", async () => {
    await mountBuilder({ template })
    await selectField("f-nota")
    expect([...body().querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim())).not.toContain("Propiedades")
  })
})

