import { readFileSync } from "node:fs"
import path from "node:path"
import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import { ApiError } from "@/api/client"
import type { AppliedTableCode, TemplatePayload } from "@/api/template"
import { body, click, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, mountCard, mountForm, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import type { JsonSchema } from "@/lib/templateCode"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { emptyDocument } from "@/types/configuration"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateBlockCode: vi.fn(),
  applyTemplateBlockCode: vi.fn(),
  getTemplateForm: vi.fn(),
  saveTemplateForm: vi.fn(),
  getTemplateSchema: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
  previewTemplateDraft: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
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

const dialog = (): HTMLElement => body().querySelector<HTMLElement>('[role="dialog"][data-card-more]')!
const panel = (): HTMLElement => dialog().querySelector<HTMLElement>('[data-more-part="propiedades"]')!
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
const openMore = async (id: string): Promise<void> => {
  await pick(buttonIn(card(id).querySelector<HTMLElement>("[data-card-simple]")!, "Más ajustes")!)
}
const openProperties = async (kind: string) => {
  const mounted = await mountCard({ template, fieldId: `f-${kind}` })
  await openMore(`f-${kind}`)
  return mounted
}
const apply = async (): Promise<void> => click(buttonIn(panel(), "Aplicar"))
const sent = (): Json => vi.mocked(templateApi.applyTemplateBlockCode).mock.calls[0]![3] as Json
const edited = (kind: string, change: (code: Json) => void): Json => {
  const code = structuredClone(official.tablas[kind]!)
  change(code)
  return code
}
const appliedTable = (kind: string, label: string): AppliedTableCode => ({ kind, definition: { ...unitsBlock, label }, fields: [], changed: true })
const fields = (code: Json, ...keys: string[]): Json => keys.reduce<Json>((node, key) => node[key] as Json, code)
const typeSelect = (dotted: string): HTMLSelectElement => control<HTMLSelectElement>(`${dotted}.tipo`)
const shownType = (dotted: string): string | null | undefined => typeSelect(dotted).selectedOptions[0]?.textContent
const own = <T extends HTMLElement>(dotted: string, selector: string): T | null => at(dotted).querySelector<T>(selector)
const lastSent = (): Json => vi.mocked(templateApi.applyTemplateBlockCode).mock.calls.at(-1)![3] as Json
const retitled = (kind: string): Json => edited(kind, (code) => {
  code.titulo = "Otro título"
})
const UNITS = "campos.unidades.campos"
const WEEKS = `${UNITS}.semanas.campos`

describe("«Más ajustes» de una tabla: «Propiedades»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async (_id, _draft, target) => ({ code: "table" in target ? structuredClone(official.tablas[target.table]) : { clave: "plan", titulo: "Planificación", campos: [] }, catalog }))
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.getTemplateForm).mockReset().mockResolvedValue({ formulario: { secciones: [] }, documento: { type: "doc", content: [] }, variables_sistema: [] })
    vi.mocked(templateApi.saveTemplateForm).mockReset().mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: [], sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("al elegir unidades muestra sus datos con sus tipos, generados desde el esquema", async () => {
    await openProperties("unidades")

    expect(templateApi.getTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "unidades" })
    expect(control("titulo").value).toBe("Distribución y planificación de las unidades")
    expect(shownType("campos.unidades")).toBe("Lista")
    expect(shownType("campos.unidades.campos.nombre")).toBe("Texto")
    expect(shownType("campos.unidades.campos.resultado")).toBe("Texto")
    expect(shownType("campos.unidades.campos.semanas.campos.semana")).toBe("Número")
    expect(shownType("campos.unidades.campos.semanas.campos.acd_h")).toBe("Número")
    expect(control("campos.unidades.minimo").value).toBe("1")
    expect(control("campos.unidades.maximo").value).toBe("8")
    expect(control("campos.unidades.campos.semanas.campos.semana.numerar").getAttribute("aria-checked")).toBe("true")
    expect(at("campos.unidades.minimo").textContent).toContain("Filas mínimas")
    expect(at("campos.unidades.campos.nombre").textContent).toContain("nombre")
    expect(control("campos.unidades.minimo").labels?.[0]?.textContent).toContain("Mínimo")
  })

  it("cambiar el título de una columna lo manda por «draft/block» y cambia el borrador, sin cambiar la clave", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("unidades", "Unidades de estudio") })
    const { payload, draft } = await openProperties("unidades")
    await change("campos.unidades.campos.nombre.titulo", "Unidad de estudio")
    await apply()

    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "unidades" }, edited("unidades", (code) => {
      fields(code, "campos", "unidades", "campos", "nombre").titulo = "Unidad de estudio"
    }), catalog)
    expect(Object.keys(fields(sent(), "campos", "unidades", "campos"))).toEqual(Object.keys(fields(official.tablas.unidades!, "campos", "unidades", "campos")))
    expect(payload().block_code).toEqual({ unidades: appliedTable("unidades", "Unidades de estudio").definition })
    expect(templateRuntime().definition?.blocks.unidades?.label).toBe("Unidades de estudio")
    expect(draft().status).toBe("unsaved")
  })

  it("abre la bibliografía con sus columnas y, al cambiar un título, manda su diseño con los colores sin tocar", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("bibliografia", "Bibliografía") })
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
    const { payload } = await openProperties("unidades")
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
    const { payload } = await openProperties("unidades")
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
    await openProperties("unidades")

    expect(at("campos.unidades.campos.nombre.ancho").textContent).toContain("Ancho de la columna")
    expect(control("campos.unidades.campos.nombre.ancho").type).toBe("number")
    expect(panel().querySelector('[data-path="campos.unidades.campos.resultado.formato"]')).toBeNull()
    const button = at("campos.unidades.campos.nombre.formato").querySelector("button")!
    expect(button.textContent).toContain("Editar en Código")
    await click(button)
    const code = dialog().querySelector<HTMLElement>('[data-more-part="codigo"]')!
    expect(code.contains(document.activeElement)).toBe(true)
    expect(code.querySelector("[data-block-code]")?.getAttribute("data-block-code")).toBe("table:unidades")
  })

  it("quitar una opción con valores de los docentes pasa por la revisión de impacto antes de guardar", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("contribucion_perfil", "Relación") })
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: true, in_progress: 2, keep: 1, lose: 1, back_to_draft: 0, careers: [] })
    await mountForm({ template })
    await pick(card("f-contribucion_perfil"))
    await openMore("f-contribucion_perfil")
    await click(at("campos.filas.campos.nivel.opciones.2").querySelector("[data-option-remove]"))
    await apply()
    expect(fields(sent(), "campos", "filas", "campos", "nivel", "opciones")).toEqual({ alta: "ALTA (A)", media: "MEDIA (M)" })
    await click(buttonIn(dialog(), "Cerrar"))
    await pick(buttonIn(body().querySelector<HTMLElement>("[data-form-topbar]")!, "Guardar")!)

    expect(templateApi.getTemplateDraftImpact).toHaveBeenCalledWith("t1", expect.objectContaining({ block_code: { contribucion_perfil: expect.anything() } }))
    expect(templateApi.importTemplateJson).not.toHaveBeenCalled()
    expect(body().querySelector("[data-impact-lines]")?.textContent).toContain("1 sílabo pierde lo escrito")
    await click([...body().querySelectorAll<HTMLElement>('[role="dialog"] button')].find((button) => button.textContent?.trim() === "Guardar"))
    expect(templateApi.importTemplateJson).toHaveBeenCalledWith("t1", expect.objectContaining({ block_code: { contribucion_perfil: appliedTable("contribucion_perfil", "Relación").definition } }))
    expect(vi.mocked(templateApi.getTemplateDraftImpact).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(templateApi.importTemplateJson).mock.invocationCallOrder[0]!)
  })

  it("ofrece los mismos tipos que el resto del editor: Texto, Elegir una y Número, más Grupo y Lista explicados", async () => {
    const units = await openProperties("unidades")

    expect([...typeSelect(`${UNITS}.nombre`).options].map((option) => option.textContent)).toEqual(["Texto", "Elegir una", "Número", "Grupo", "Lista"])
    expect([...typeSelect(`${UNITS}.nombre`).options].map((option) => option.textContent)).not.toContain("Texto largo")
    expect(shownType(`${UNITS}.resultado`)).toBe("Texto")
    expect(shownType(`${WEEKS}.acd_h`)).toBe("Número")
    expect(own<HTMLSelectElement>(`${WEEKS}.acd_h`, "[data-number-format]")!.selectedOptions[0]?.textContent).toBe("Horas")
    expect(own<HTMLSelectElement>(`${WEEKS}.semana`, "[data-number-format]")!.selectedOptions[0]?.textContent).toBe("Número")
    expect(own(`${UNITS}.nombre`, "[data-number-format]")).toBeNull()
    expect(at("campos.unidades").querySelector("[data-type-description]")!.textContent).toBe("Repite los mismos datos en varias filas")
    units.unmount()

    await openProperties("identificacion")
    expect(shownType("campos.disability")).toBe("Grupo")
    expect(at("campos.disability").querySelector("[data-type-description]")!.textContent).toBe("Reúne varios datos que van juntos")
    expect(shownType("campos.disability.campos.answer")).toBe("Elegir una")
  })

  it.each(["identificacion", "unidades", "contribucion_perfil"])("cada tipo antiguo de «%s» vuelve al JSON igual byte a byte", async (kind) => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable(kind, "Otro título") })
    await openProperties(kind)
    await change("titulo", "Otro título")
    await apply()

    expect(JSON.stringify(sent())).toBe(JSON.stringify(retitled(kind)))
  })

  it("«Texto largo» es «Texto» con «Varias líneas»: apagar y encender deja el JSON igual, y encenderlo en un texto lo guarda como texto largo", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("unidades", "Otro título") })
    await openProperties("unidades")
    const lines = (dotted: string): HTMLElement => own<HTMLElement>(dotted, "[data-text-lines]")!

    expect(lines(`${UNITS}.resultado`).getAttribute("aria-checked")).toBe("true")
    expect(lines(`${UNITS}.nombre`).getAttribute("aria-checked")).toBe("false")
    expect(own(`${WEEKS}.semana`, "[data-text-lines]")).toBeNull()
    expect(at(`${UNITS}.resultado`).textContent).toContain("Varias líneas")
    await click(lines(`${UNITS}.resultado`))
    expect(lines(`${UNITS}.resultado`).getAttribute("aria-checked")).toBe("false")
    await click(lines(`${UNITS}.resultado`))
    await change("titulo", "Otro título")
    await apply()
    expect(JSON.stringify(sent())).toBe(JSON.stringify(retitled("unidades")))

    await click(lines(`${UNITS}.nombre`))
    await apply()
    const name = fields(official.tablas.unidades!, "campos", "unidades", "campos", "nombre")
    expect(JSON.stringify(fields(lastSent(), "campos", "unidades", "campos", "nombre"))).toBe(JSON.stringify({ ...name, tipo: "texto largo" }))
  })

  it("«Horas» es «Número» con «Formato»: ida y vuelta igual, y elegir Horas en un número lo guarda como horas", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("unidades", "Otro título") })
    await openProperties("unidades")
    const format = (dotted: string): HTMLSelectElement => own<HTMLSelectElement>(dotted, "[data-number-format]")!
    const pick = async (dotted: string, label: string): Promise<void> => {
      const option = [...format(dotted).options].find((item) => item.textContent === label)!
      fireEvent.change(format(dotted), { target: { value: option.value } })
      await settle()
    }

    expect([...format(`${WEEKS}.acd_h`).options].map((option) => option.textContent)).toEqual(["Número", "Horas"])
    await pick(`${WEEKS}.acd_h`, "Número")
    await pick(`${WEEKS}.acd_h`, "Horas")
    await change("titulo", "Otro título")
    await apply()
    expect(JSON.stringify(sent())).toBe(JSON.stringify(retitled("unidades")))

    await pick(`${WEEKS}.semana`, "Horas")
    await apply()
    const week = fields(official.tablas.unidades!, "campos", "unidades", "campos", "semanas", "campos", "semana")
    expect(JSON.stringify(fields(lastSent(), "campos", "unidades", "campos", "semanas", "campos", "semana"))).toBe(JSON.stringify({ ...week, tipo: "horas" }))
  })

  it("Sí/no es «Elegir una» con sus dos opciones: cambiar una la guarda como opciones y «Sí / No» la deja en Sí/no", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("identificacion", "Otro título") })
    await openProperties("identificacion")
    const answer = "campos.disability.campos.answer"
    const original = fields(official.tablas.identificacion!, "campos", "disability", "campos", "answer")

    expect([control(`${answer}.opciones.0`).value, control(`${answer}.opciones.1`).value]).toEqual(["Sí", "No"])
    await change(`${answer}.opciones.1`, "No aplica")
    await change(`${answer}.opciones.1`, "No")
    await change("titulo", "Otro título")
    await apply()
    expect(JSON.stringify(sent())).toBe(JSON.stringify(retitled("identificacion")))

    await change(`${answer}.opciones.1`, "No aplica")
    await apply()
    expect(JSON.stringify(fields(lastSent(), "campos", "disability", "campos", "answer"))).toBe(JSON.stringify({ ...original, tipo: "opciones", opciones: { si: "Sí", no: "No aplica" } }))

    const button = own<HTMLButtonElement>(answer, "[data-yes-no]")!
    expect(button.textContent).toBe("Sí / No")
    expect(button.querySelector("svg")).not.toBeNull()
    await click(button)
    await apply()
    expect(JSON.stringify(fields(lastSent(), "campos", "disability", "campos", "answer"))).toBe(JSON.stringify(original))
  })

  it("«Sí / No» convierte unas opciones en Sí/no sin tocar lo demás", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("contribucion_perfil", "Relación") })
    await openProperties("contribucion_perfil")
    const level = "campos.filas.campos.nivel"

    expect(shownType(level)).toBe("Elegir una")
    await click(own(level, "[data-yes-no]"))
    expect([control(`${level}.opciones.0`).value, control(`${level}.opciones.1`).value]).toEqual(["Sí", "No"])
    await apply()
    expect(fields(sent(), "campos", "filas", "campos", "nivel")).toEqual({ tipo: "sí/no", titulo: "Nivel de contribución", mostrar_como: "círculo" })
  })

  it("el «Elemento» de una lista se edita con los mismos controles que un dato, sin «Código»", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: appliedTable("objetivos_especificos", "Objetivos específicos") })
    await openProperties("objetivos_especificos")
    const element = "campos.objetivos.elemento"
    const before = fields(official.tablas.objetivos_especificos!, "campos", "objetivos", "elemento")

    expect(at("campos.objetivos").textContent).not.toContain("Editar en Código")
    expect(panel().querySelector('[data-path="campos.objetivos.campos"]')).toBeNull()
    expect(at(element).textContent).toContain("Elemento")
    expect([...typeSelect(element).options].map((option) => option.textContent)).toEqual(["Texto", "Elegir una", "Número", "Grupo"])
    expect(shownType(element)).toBe("Texto")
    expect(own<HTMLElement>(element, "[data-text-lines]")!.getAttribute("aria-checked")).toBe("true")
    expect(own(element, "[data-field-remove]")).toBeNull()
    await change(`${element}.ayuda`, "Escriba un objetivo.")
    await click(own(element, "[data-text-lines]"))
    await apply()
    expect(JSON.stringify(fields(sent(), "campos", "objetivos", "elemento"))).toBe(JSON.stringify({ ...before, tipo: "texto", ayuda: "Escriba un objetivo." }))

    fireEvent.change(typeSelect(element), { target: { value: "opciones" } })
    await settle()
    await apply()
    expect(fields(lastSent(), "campos", "objetivos", "elemento")).toEqual({ tipo: "opciones", mensaje_error: before.mensaje_error, opciones: { opcion_1: "Opción 1" } })
  })

  it.each(KINDS)("ida y vuelta: abrir «%s», no cambiar nada y aplicar deja el borrador idéntico", async (kind) => {
    const { payload, draft } = await openProperties(kind)
    const before = JSON.stringify(payload())
    await change("titulo", "Otro título")
    await change("titulo", String(official.tablas[kind]!.titulo))
    await apply()

    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(before)
    expect(draft().status).toBe("saved")
  })

  it("un campo sin tabla no ofrece «Más ajustes»", async () => {
    await mountCard({ template, fieldId: "f-nota" })
    expect(card("f-nota").querySelector("[data-card-simple]")).toBeNull()
    expect(buttonIn(card("f-nota"), "Más ajustes")).toBeUndefined()
  })
})

