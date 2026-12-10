import { readFileSync } from "node:fs"
import path from "node:path"
import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import * as templateApi from "@/api/template"
import type { DesignedTable, RepeatableTableDesign, TemplateDraftPayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, cardButton, changedFields, closeSettings, mountCard, mountForm, officialTemplate, openMenu, openSettings, pick, typeIn, waitAutoApply } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { JsonSchema } from "@/lib/templateCode"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Json = Record<string, unknown>
const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const schema = JSON.parse(readFileSync(path.join(folder, "plantilla.schema.json"), "utf8")) as JsonSchema
const officialJson = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { tablas: Record<string, Json>; colores: Json; estilos: Json }
const catalog = { colores: officialJson.colores, estilos: officialJson.estilos }
const TABLE = "Tabla (el docente agrega filas)"
const keyOf = (title: string): string => title.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase()
const designed = (sent: RepeatableTableDesign): DesignedTable => {
  const columns = sent.columns.map((column) => ({ ...column, key: column.key ?? keyOf(column.title) }))
  const properties = Object.fromEntries(columns.map((column) => [column.key, { type: "string", maxLength: 200, multiline: false }]))
  return {
    kind: sent.kind,
    definition: { label: sent.label, props: {}, value: { filas: { type: "array", minItems: 1, maxItems: 10, initial: 1, items: { type: "object", properties } } }, rules: [], layout: [] } as unknown as BlockDefinition,
    design: { ...sent, list: "filas", columns },
    initial: { filas: [Object.fromEntries(columns.map((column) => [column.key, ""]))] },
  }
}
const contentOf = (payload: TemplateDraftPayload, key: string): DocumentNode => payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)!.content
const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const tableEditor = (id: string): HTMLElement => {
  const element = card(id).querySelector<HTMLElement>("[data-card-table]")
  expect(element, id).toBeTruthy()
  return element!
}
const columnTitles = (root: HTMLElement): string[] => [...root.querySelectorAll<HTMLInputElement>("ol > [data-table-column] [data-column-title]")].map((input) => input.value)
const simple = (id: string): HTMLElement => {
  const element = card(id).querySelector<HTMLElement>("[data-card-simple]")
  expect(element, id).toBeTruthy()
  return element!
}
const control = (root: ParentNode, path: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-path="${path}"] > :is(input, textarea, [role="switch"])`)
const read = (root: ParentNode, path: string): string | boolean | null => {
  const element = control(root, path)
  if (!element) return null
  return element.getAttribute("role") === "switch" ? element.getAttribute("aria-checked") === "true" : (element as HTMLInputElement).value
}
const outlineOf = (id: string): { lists: string[]; data: Array<Array<string | boolean | null>> } => {
  const view = simple(id)
  return {
    lists: [...view.querySelectorAll<HTMLElement>("[data-card-list]")].map((list) => ["titulo", "minimo", "maximo"].map((name) => read(view, `${list.dataset.path}.${name}`)).join(" ")),
    data: [...view.querySelectorAll<HTMLElement>("[data-card-datum]")].map((datum) => ["titulo", "min_caracteres", "ayuda"].map((name) => read(view, `${datum.dataset.path}.${name}`))),
  }
}
const officialCode = (): void => {
  vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
  vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async (_id, _draft, target) => ({ code: structuredClone(officialJson.tablas["table" in target ? target.table : ""]), catalog }))
  vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
}
const appliedTable = (kind: string, label: string) => ({
  kind,
  definition: { ...((definition as unknown as TemplateDefinitionPayload).blocks[kind] as BlockDefinition), label },
  fields: [],
  changed: true,
})

const responseOf = (payload: TemplateDraftPayload, key: string): DocumentNode =>
  payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)!.content.content![0]!.content![0]!
const typeOf = (id: string): string => card(id).querySelector("[data-card-type]")!.textContent!.trim()
const typeItems = (): HTMLElement[] => [...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
const chooseType = async (id: string, label: string): Promise<void> => {
  await openMenu(card(id).querySelector("[data-card-type]"))
  const item = typeItems().find((entry) => entry.textContent?.trim() === label)
  expect(item, label).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}
const alert = (): HTMLElement | null => body().querySelector('[role="alertdialog"]')
const option = (id: string, index: number): HTMLInputElement => card(id).querySelector<HTMLInputElement>(`[aria-label="Opción ${index}"]`)!
const optionTitles = (id: string): string[] => [...card(id).querySelectorAll<HTMLInputElement>('[data-card-options] input[aria-label^="Opción "]')].map((input) => input.value)

describe("TemplateFormCard", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("el menú de tipos tiene los nombres de Google con separadores, y cambiar a un tipo sin opciones avisa antes de perderlas", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = payload()

    await openMenu(card("f-nombre_campus").querySelector("[data-card-type]"))
    const menu = body().querySelector('[role="menu"]')!
    expect([...menu.querySelectorAll('[role="menuitemradio"], [role="separator"]')].map((child) => (child.getAttribute("role") === "separator" ? "|" : child.textContent?.trim()))).toEqual([
      "Respuesta corta", "Párrafo", "|", "Varias opciones", "Casillas", "Desplegable", "|", "Número", "|", "Escala lineal", "Tabla (el docente agrega filas)", "Lista (el docente agrega entradas)", "Tabla fija (la escribe el admin)", "|", "Fecha", "Hora",
    ])
    fireEvent.keyDown(menu, { key: "Escape" })
    await settle()

    await chooseType("f-nombre_campus", "Casillas")
    expect(alert()).toBeNull()
    expect(typeOf("f-nombre_campus")).toBe("Casillas")
    expect(responseOf(payload(), "nombre_campus").attrs).toMatchObject({ kind: "varias", id: "campus", options: responseOf(base, "nombre_campus").attrs!.options })

    await chooseType("f-nombre_campus", "Párrafo")
    expect(alert()!.textContent).toContain("Se perderán las opciones de esta pregunta")
    await pick(buttonIn(alert()!, "Cancelar")!)
    expect(typeOf("f-nombre_campus")).toBe("Casillas")
    expect(responseOf(payload(), "nombre_campus").attrs!.kind).toBe("varias")

    await chooseType("f-nombre_campus", "Párrafo")
    await pick(buttonIn(alert()!, "Cambiar tipo")!)
    expect(typeOf("f-nombre_campus")).toBe("Párrafo")
    expect(responseOf(payload(), "nombre_campus").attrs).toMatchObject({ kind: "texto", options: [], id: "campus" })

    await chooseType("f-descripcion", "Varias opciones")
    expect(alert()).toBeNull()
    expect(responseOf(payload(), "descripcion").attrs).toMatchObject({ kind: "una", options: [{ const: "o1", title: "Opción 1" }] })
    expect(changedFields(base, payload())).toEqual(["nombre_campus", "descripcion"])
  })

  it("todos los tipos se pueden elegir, también la tabla; «Cancelar» la deja como estaba", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = JSON.stringify(payload())

    await openMenu(card("f-descripcion").querySelector("[data-card-type]"))
    expect(typeItems().filter((item) => item.hasAttribute("data-disabled")).map((item) => item.textContent?.trim())).toEqual([])
    fireEvent.keyDown(body().querySelector('[role="menu"]')!, { key: "Escape" })
    await settle()

    await chooseType("f-descripcion", TABLE)
    expect(alert()).toBeNull()
    expect(typeOf("f-descripcion")).toBe(TABLE)
    expect(columnTitles(tableEditor("f-descripcion"))).toEqual(["Columna 1"])
    expect(card("f-descripcion").querySelector("[data-card-required]")).toBeNull()
    expect((await openSettings("f-descripcion")).querySelector("[data-card-format]")).toBeNull()
    await closeSettings()
    await pick(buttonIn(tableEditor("f-descripcion"), "Cancelar")!)

    expect(card("f-descripcion").querySelector("[data-card-table]")).toBeNull()
    expect(typeOf("f-descripcion")).toBe("Párrafo")
    expect(templateApi.designRepeatableTable).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(base)
  })

  it("una pregunta con opciones pasa a tabla: avisa antes, se arma con sus columnas en la tarjeta y se deshace de una vez", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = payload()

    await chooseType("f-nombre_campus", TABLE)
    expect(alert()!.textContent).toContain("Se perderán las opciones de esta pregunta")
    await pick(buttonIn(alert()!, "Cambiar tipo")!)
    expect(JSON.stringify(payload())).toBe(JSON.stringify(base))
    const editor = tableEditor("f-nombre_campus")
    await typeIn(editor.querySelector("[data-table-label]"), "Sedes")
    await typeIn(editor.querySelector("[data-column-title]"), "Sede")
    await pick(buttonIn(editor, "Insertar tabla")!)

    expect(templateApi.designRepeatableTable).toHaveBeenCalledWith("oficial", expect.objectContaining({ kind: "tabla_sedes", new: true, label: "Sedes", columns: [expect.objectContaining({ title: "Sede", type: "text" })] }))
    const after = payload()
    expect(changedFields(base, after)).toEqual(["nombre_campus"])
    expect(contentOf(after, "nombre_campus")).toEqual({ type: "doc", content: [{ type: "documentBlock", attrs: { kind: "tabla_sedes", props: {}, value: { filas: [{ sede: "" }] } } }] })
    expect(after.block_changes).toEqual({ tabla_sedes: expect.objectContaining({ label: "Sedes" }) })
    expect(typeOf("f-nombre_campus")).toBe(TABLE)
    expect(columnTitles(tableEditor("f-nombre_campus"))).toEqual(["Sede"])
    expect(buttonIn(tableEditor("f-nombre_campus"), "Insertar tabla")).toBeUndefined()
    expect(buttonIn(tableEditor("f-nombre_campus"), "Aplicar cambios")).toBeUndefined()

    await pick(cardButton(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(JSON.stringify(base))
    expect(typeOf("f-nombre_campus")).toBe("Desplegable")
    expect(card("f-nombre_campus").querySelector("[data-card-table]")).toBeNull()
    expect(cardButton(topBar(), "Deshacer")!.disabled).toBe(true)
  })

  it("las columnas de la tabla se editan en la tarjeta, de arriba abajo, y se aplican solas, cambiando solo esa tabla en un paso", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseType("f-descripcion", TABLE)
    await typeIn(tableEditor("f-descripcion").querySelector("[data-table-label]"), "Prácticas")
    await typeIn(tableEditor("f-descripcion").querySelector("[data-column-title]"), "Tema")
    await pick(buttonIn(tableEditor("f-descripcion"), "Insertar tabla")!)
    const created = payload()

    const editor = tableEditor("f-descripcion")
    await pick(editor.querySelector("[data-table-add-column]")!)
    await typeIn(editor.querySelectorAll("[data-column-title]")[1], "Horas")
    await pick(editor.querySelectorAll<HTMLElement>("[data-column-required]")[1]!)
    expect(columnTitles(editor)).toEqual(["Tema", "Horas"])
    expect(JSON.stringify(payload())).toBe(JSON.stringify(created))
    await waitAutoApply()

    const sent = vi.mocked(templateApi.designRepeatableTable).mock.calls.at(-1)!
    expect(sent[0]).toBe("oficial")
    expect(sent[1]).not.toHaveProperty("new")
    expect(sent[1]).toMatchObject({ kind: "tabla_practicas", label: "Prácticas", columns: [{ key: "tema", title: "Tema", required: false }, { title: "Horas", required: true }] })
    const edited = payload()
    expect(changedFields(created, edited)).toEqual([])
    expect(Object.keys(edited.block_changes!)).toEqual(["tabla_practicas"])
    expect(edited.block_changes!.tabla_practicas).not.toEqual(created.block_changes!.tabla_practicas)

    await pick(cardButton(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(JSON.stringify(created))
    expect(columnTitles(tableEditor("f-descripcion"))).toEqual(["Tema"])
  })

  it("cada tabla oficial muestra al elegir su tarjeta solo lo que entiende Administración: nombre, mínimo y máximo de las filas, y por dato su título, «Obligatoria» y ayuda", async () => {
    officialCode()
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = JSON.stringify(payload())

    expect(card("f-unidades").querySelector("[data-card-description]")).toBeNull()
    expect(card("f-unidades").textContent).not.toContain("Pulse la tarjeta")
    expect(card("f-unidades").querySelector("[data-card-simple]")).toBeNull()
    expect(templateApi.getTemplateBlockCode).not.toHaveBeenCalled()

    const books = { lists: ["libro 1 40"], data: ["Autor", "Título", "Año", "Ciudad", "Editorial", "ISBN", "Código"].map((title) => [title, false, ""]) }
    const expected: Record<string, ReturnType<typeof outlineOf>> = {
      "f-asignatura": { lists: [], data: [["Estudiantes con discapacidad", null, null], ["Tipo de discapacidad", false, ""], ["Breve descripción", false, ""]] },
      "f-objetivos_especificos": { lists: ["objetivo 1 8"], data: [[null, false, "Escribe un objetivo específico."]] },
      "f-resultados_aprendizaje": { lists: ["resultado 1 8"], data: [[null, false, "Cada resultado se redacta a partir del objetivo específico con el mismo número (punto 3)."]] },
      "f-unidades": {
        lists: ["unidad 1 8", "semana 0 52"],
        data: [
          ["Nombre de la unidad", false, ""],
          ["Resultados de aprendizaje", false, ""],
          ["Contenidos temáticos", false, "Tema(s):\nSubtemas"],
          ["Semanas", null, ""],
          ["ACD", null, ""],
          ["APE", null, ""],
          ["AA", null, ""],
          ["Aprendizaje en contacto con el docente (ACD)", false, ""],
          ["Aprendizaje práctico-experimental (APE)", false, ""],
          ["Aprendizaje autónomo (AA)", false, ""],
          ["Evaluación de los aprendizajes", false, ""],
        ],
      },
      "f-indicadores_evaluacion": { lists: [], data: [] },
      "f-contribucion_perfil": {
        lists: ["resultado 4 100"],
        data: [["Resultados de aprendizaje de la asignatura", false, ""], ["Nivel de contribución", null, null], ["Resultados de aprendizaje que aportan al perfil de egreso de la carrera", false, ""]],
      },
      "f-bibliografia": books,
      "f-bibliografia_complementaria": books,
    }
    for (const [id, shown] of Object.entries(expected)) {
      await pick(card(id))
      expect(outlineOf(id), id).toEqual(shown)
      const view = simple(id)
      expect(view.querySelectorAll("select"), id).toHaveLength(0)
      expect(view.textContent, id).not.toMatch(/Clave|Mensaje de error|Varias líneas|Quitar dato/)
      expect(view.querySelector("[data-card-fixed]")!.textContent, id).toContain("diseño de la UEB")
      expect(buttonIn(view, "Más ajustes"), id).toBeTruthy()
    }
    expect(simple("f-bibliografia").querySelector('[data-path="campos.libros.titulo"]')!.textContent).toContain("El docente pulsa «Agregar libro»")
    expect(simple("f-unidades").querySelector('[data-path="campos.unidades.campos.semanas"] legend')!.textContent).toBe("Filas de cada unidad")
    await pick(card("f-firmas"))
    expect(card("f-firmas").querySelector("[data-card-simple]")).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(JSON.stringify(payload())).toBe(base)
    expect(JSON.stringify(vi.mocked(templateApi.checkTemplateDraft).mock.calls.at(-1)![1])).toBe(base)
  })

  it("en la vista sencilla, cambiar el mínimo, «Obligatoria» y la ayuda manda solo esos cambios y cambia solo esa tabla, en un paso de deshacer", async () => {
    officialCode()
    const applied = appliedTable("bibliografia", "Bibliografía")
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied })
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = JSON.stringify(payload())

    await pick(card("f-bibliografia"))
    const view = simple("f-bibliografia")
    expect(view.querySelector("[data-card-pending]")).toBeNull()
    await typeIn(control(view, "campos.libros.minimo"), "2")
    await pick(control(view, "campos.libros.campos.autor.min_caracteres")!)
    await typeIn(control(view, "campos.libros.campos.titulo.ayuda"), "Título completo del libro")
    expect(view.querySelector("[data-card-pending]")!.textContent).toBe("Hay cambios sin aplicar.")
    expect(JSON.stringify(payload())).toBe(base)

    await pick(buttonIn(view, "Aplicar")!)
    const code = structuredClone(officialJson.tablas.bibliografia) as { campos: { libros: Json & { campos: Record<string, Json> } } }
    code.campos.libros.minimo = 2
    code.campos.libros.campos.autor!.min_caracteres = 1
    code.campos.libros.campos.titulo!.ayuda = "Título completo del libro"
    const [, sent, target, value, sentCatalog] = vi.mocked(templateApi.applyTemplateBlockCode).mock.calls[0]!
    expect([JSON.stringify(sent), target, JSON.stringify(value), sentCatalog]).toEqual([base, { table: "bibliografia" }, JSON.stringify(code), catalog])
    const { block_code: changed, ...rest } = payload()
    expect(changed).toEqual({ bibliografia: applied.definition })
    expect(JSON.stringify(rest)).toBe(base)

    await pick(cardButton(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(base)
    expect(cardButton(topBar(), "Deshacer")!.disabled).toBe(true)
  })

  it("«Más ajustes» abre las propiedades completas de la tabla, y su «Aplicar» cambia solo esa tabla en un paso sin cerrar la ventana", async () => {
    officialCode()
    const applied = appliedTable("unidades", "Unidades de estudio")
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied })
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = payload()

    await pick(card("f-unidades"))
    await pick(buttonIn(simple("f-unidades"), "Más ajustes")!)
    const dialog = body().querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.querySelector("h2")!.textContent).toBe("Más ajustes de la tabla «Distribución y planificación de las unidades»")
    expect(dialog.textContent).toContain("Clave: unidades")
    expect(dialog.textContent).toContain("Mensaje de error")
    await typeIn(dialog.querySelector('[data-path="titulo"] input'), "Unidades de estudio")
    await pick(buttonIn(dialog, "Aplicar")!)

    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("oficial", base, { table: "unidades" }, expect.objectContaining({ titulo: "Unidades de estudio" }), catalog)
    expect(body().querySelector('[role="dialog"]')).toBe(dialog)
    await pick(buttonIn(dialog, "Cerrar")!)
    expect(body().querySelector('[role="dialog"]')).toBeNull()
    const after = payload()
    expect(changedFields(base, after)).toEqual([])
    expect(after.block_code).toEqual({ unidades: applied.definition })

    await pick(cardButton(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(JSON.stringify(base))
    expect(cardButton(topBar(), "Deshacer")!.disabled).toBe(true)
  })

  it("si «Aplicar» falla, la vista sencilla marca el dato con su error y lista aparte los que están en «Más ajustes»", async () => {
    officialCode()
    vi.mocked(templateApi.applyTemplateBlockCode).mockRejectedValue(
      new ApiError("Datos inválidos", 422, {
        definition: ["tablas.bibliografia.campos.libros.minimo: debe ser un número entero entre 0 y 40.", "tablas.bibliografia.campos.libros.mensaje_error: admite hasta 300 caracteres."],
      }),
    )
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = JSON.stringify(payload())

    await pick(card("f-bibliografia"))
    const view = simple("f-bibliografia")
    await typeIn(control(view, "campos.libros.minimo"), "-1")
    await pick(buttonIn(view, "Aplicar")!)

    const minimum = view.querySelector<HTMLElement>('[data-path="campos.libros.minimo"]')!
    expect(minimum.dataset.invalid).toBe("true")
    expect(minimum.querySelector('[data-slot="field-error"]')!.textContent).toBe("debe ser un número entero entre 0 y 40")
    expect(document.activeElement).toBe(control(view, "campos.libros.minimo"))
    const problems = view.querySelector<HTMLElement>("[data-card-errors]")!
    expect(problems.textContent).toContain("admite hasta 300 caracteres")
    expect(problems.textContent).toContain("«Más ajustes»")
    expect(JSON.stringify(payload())).toBe(base)
  })

  it("sin tocar nada, abrir las tarjetas de tabla deja cada petición igual a la plantilla oficial; cambiar una tabla manda solo esa tabla", async () => {
    const unitsBlock = (definition as unknown as TemplateDefinitionPayload).blocks.unidades as BlockDefinition
    const applied = { kind: "unidades", definition: { ...unitsBlock, label: "Unidades de estudio" }, fields: [], changed: true }
    const template = officialTemplate()
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async (_id, _draft, target) => ({ code: structuredClone(officialJson.tablas["table" in target ? target.table : ""]), catalog }))
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: template.sections, sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    const { payload } = await mountForm({ template })
    const base = JSON.stringify(payload())
    const sent = (mock: { mock: { calls: unknown[][] } }): string => JSON.stringify(mock.mock.calls.at(-1)![1])

    for (const id of ["f-asignatura", "f-objetivos_especificos", "f-unidades", "f-bibliografia", "f-firmas"]) await pick(card(id))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(sent(vi.mocked(templateApi.checkTemplateDraft))).toBe(base)
    expect(vi.mocked(templateApi.getTemplateBlockCode).mock.calls.map((call) => [JSON.stringify(call[1]), call[2]])).toEqual(
      ["identificacion", "objetivos_especificos", "unidades", "bibliografia"].map((table) => [base, { table }]),
    )
    await pick(buttonIn(topBar(), "Vista previa")!)
    expect(sent(vi.mocked(templateApi.previewTemplateDraft))).toBe(base)
    await pick(buttonIn(topBar(), "Volver a editar")!)

    await pick(card("f-unidades"))
    await typeIn(control(simple("f-unidades"), "campos.unidades.titulo"), "tema")
    await pick(buttonIn(simple("f-unidades"), "Aplicar")!)
    await pick(buttonIn(topBar(), "Guardar")!)

    for (const mock of [vi.mocked(templateApi.getTemplateDraftImpact), vi.mocked(templateApi.importTemplateJson)]) {
      const { block_code: code, ...rest } = mock.mock.calls.at(-1)![1] as TemplateDraftPayload
      expect(code).toEqual({ unidades: applied.definition })
      expect(JSON.stringify(rest)).toBe(base)
    }
  })

  it("la tarjeta de identificación lleva el nombre de su tabla, sin cambiar lo guardado", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = JSON.stringify(payload())

    const name = card("f-asignatura").querySelector<HTMLInputElement>("[data-card-name]")!
    expect([name.value, name.placeholder]).toEqual(["", "Identificación institucional"])
    expect(card("f-asignatura").querySelector("article")!.getAttribute("aria-label")).toBe("Identificación institucional")
    expect(card("f-descripcion").querySelector<HTMLInputElement>("[data-card-name]")!.placeholder).toBe("Pregunta sin título")
    expect(JSON.stringify(payload())).toBe(base)
  })

  it("una tabla guardada con su diseño muestra sus columnas en la tarjeta en vez de las propiedades", async () => {
    const books: RepeatableTableDesign = {
      kind: "bibliografia", label: "Bibliografía", list: "libros", item: "libro", min: 1, max: 40, initial: 1, band: null,
      columns: [
        { key: "autor", title: "Autor", type: "text", max_length: 1000, multiline: false, width: null, required: false },
        { key: "titulo", title: "Título", type: "text", max_length: 1000, multiline: false, width: null, required: true },
      ],
    }
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designed(sent))
    const template = officialTemplate()
    const { payload } = await mountCard({ template, fieldId: "f-bibliografia", designs: { bibliografia: { design: books, reason: null } } })
    const base = payload()

    expect(card("f-bibliografia").querySelector("[data-card-simple]")).toBeNull()
    expect(columnTitles(tableEditor("f-bibliografia"))).toEqual(["Autor", "Título"])
    await typeIn(tableEditor("f-bibliografia").querySelectorAll("[data-column-title]")[0], "Autores")
    await waitAutoApply()

    expect(vi.mocked(templateApi.designRepeatableTable).mock.calls[0]![1]).toMatchObject({ kind: "bibliografia", columns: [{ key: "autor", title: "Autores" }, { key: "titulo", title: "Título" }] })
    expect(changedFields(base, payload())).toEqual([])
    expect(Object.keys(payload().block_changes!)).toEqual(["bibliografia"])
  })

  it("el constructor pasa a la tarjeta el diseño guardado de su tabla", async () => {
    const books: RepeatableTableDesign = {
      kind: "bibliografia", label: "Bibliografía", list: "libros", item: "libro", min: 1, max: 40, initial: 1, band: null,
      columns: [{ key: "autor", title: "Autor", type: "text", max_length: 1000, multiline: false, width: null, required: false }],
    }
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: { bibliografia: { design: books, reason: null } } })
    const base = JSON.stringify(payload())

    expect(card("f-bibliografia").querySelector("[data-block-properties]")).toBeNull()
    expect(columnTitles(tableEditor("f-bibliografia"))).toEqual(["Autor"])
    expect(JSON.stringify(payload())).toBe(base)
  })

  it("«Respuesta corta» no muestra líneas de ayuda en la tarjeta, no tiene «Con formato» y se guarda en una sola línea", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = payload()

    await chooseType("f-descripcion", "Respuesta corta")
    expect(typeOf("f-descripcion")).toBe("Respuesta corta")
    expect(card("f-descripcion").querySelector("[data-card-short], [data-card-description]")).toBeNull()
    expect(card("f-descripcion").textContent).not.toContain("Texto de respuesta corta")
    expect(card("f-descripcion").textContent).not.toContain("Una sola línea")
    expect((await openSettings("f-descripcion")).querySelector("[data-card-format]")).toBeNull()
    await closeSettings()
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "texto", options: [], value: "", singleLine: true })

    await chooseType("f-descripcion", "Párrafo")
    expect((await openSettings("f-descripcion")).querySelector("[data-card-format]")).not.toBeNull()
    await closeSettings()
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "texto", options: [], value: "", format: false })
    expect(changedFields(base, payload())).toEqual(["descripcion"])
  })

  it("«Número» pide el formato, Número u Horas", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })

    await chooseType("f-descripcion", "Número")
    const format = card("f-descripcion").querySelector<HTMLSelectElement>("[data-card-number-format]")!
    expect(card("f-descripcion").querySelector(`label[for="${format.id}"]`)!.textContent).toBe("Formato")
    expect([format.value, [...format.options].map((item) => item.textContent)]).toEqual(["numero", ["Número", "Horas"]])
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "numero", options: [], value: null })
    await typeIn(format, "horas")
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "numero", options: [], value: null, numberFormat: "horas" })
  })

  it("«Escala lineal» pide desde, hasta y las etiquetas de los extremos, con los mismos controles de la herramienta de respuesta", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })

    await chooseType("f-descripcion", "Escala lineal")
    const scale = card("f-descripcion")
    expect([scale.querySelector<HTMLSelectElement>("[data-response-scale-min]")!.value, scale.querySelector<HTMLSelectElement>("[data-response-scale-max]")!.value]).toEqual(["1", "5"])
    await typeIn(scale.querySelector("[data-response-scale-min]"), "0")
    await typeIn(scale.querySelector("[data-response-scale-max]"), "10")
    await typeIn(scale.querySelector("[data-response-min-label]"), "Nada ")
    expect(scale.querySelector<HTMLInputElement>("[data-response-min-label]")!.value).toBe("Nada ")
    await typeIn(scale.querySelector("[data-response-min-label]"), "Nada de acuerdo")
    expect(scale.querySelector(`label[for="${scale.querySelector("[data-response-min-label]")!.id}"]`)!.textContent).toBe("Etiqueta del 0")
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "escala", options: [], value: null, scaleMin: 0, scaleMax: 10, minLabel: "Nada de acuerdo" })
  })

  it("«Fecha» y «Hora» no piden nada más, y pasar de opciones a escala avisa antes de perderlas", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })

    await chooseType("f-descripcion", "Fecha")
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "fecha", options: [], value: "" })
    expect(card("f-descripcion").querySelector("[data-card-number-format], [data-response-scale-min], [data-card-options]")).toBeNull()
    expect((await openSettings("f-descripcion")).querySelector("[data-card-format]")).toBeNull()
    await closeSettings()
    await chooseType("f-descripcion", "Hora")
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "hora", options: [], value: "" })

    await chooseType("f-nombre_campus", "Escala lineal")
    expect(alert()!.textContent).toContain("Se perderán las opciones de esta pregunta")
    await pick(buttonIn(alert()!, "Cambiar tipo")!)
    expect(responseOf(payload(), "nombre_campus").attrs).toMatchObject({ kind: "escala", options: [], id: "campus" })
  })

  it("en las opciones, Enter agrega la siguiente, Retroceso borra una vacía y «Pegar varias» agrega una por línea", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const before = optionTitles("f-nombre_campus")
    expect(before).toHaveLength(5)

    fireEvent.keyDown(option("f-nombre_campus", 5), { key: "Enter" })
    await settle()
    expect(optionTitles("f-nombre_campus")).toEqual([...before, ""])
    expect(document.activeElement).toBe(option("f-nombre_campus", 6))
    await typeIn(option("f-nombre_campus", 6), "Extensión Echeandía")
    expect((responseOf(payload(), "nombre_campus").attrs!.options as Array<{ title: string }>).map((item) => item.title)).toEqual([...before, "Extensión Echeandía"])

    fireEvent.keyDown(option("f-nombre_campus", 6), { key: "Enter" })
    await settle()
    fireEvent.keyDown(option("f-nombre_campus", 7), { key: "Backspace" })
    await settle()
    expect(optionTitles("f-nombre_campus")).toEqual([...before, "Extensión Echeandía"])
    expect(document.activeElement).toBe(option("f-nombre_campus", 6))

    fireEvent.keyDown(option("f-nombre_campus", 2), { key: "ArrowUp", altKey: true })
    await settle()
    expect(optionTitles("f-nombre_campus").slice(0, 2)).toEqual([before[1], before[0]])

    await pick(buttonIn(card("f-nombre_campus"), "Pegar varias")!)
    await typeIn(card("f-nombre_campus").querySelector('[aria-label="Opciones, una por línea"]'), "Sede Norte\n\nSede Sur\n")
    await pick(buttonIn(card("f-nombre_campus"), "Agregar opciones")!)
    const titles = (responseOf(payload(), "nombre_campus").attrs!.options as Array<{ title: string }>).map((item) => item.title)
    expect(titles.slice(-2)).toEqual(["Sede Norte", "Sede Sur"])
    expect(new Set((responseOf(payload(), "nombre_campus").attrs!.options as Array<{ const: string }>).map((item) => item.const)).size).toBe(titles.length)
  })
})
