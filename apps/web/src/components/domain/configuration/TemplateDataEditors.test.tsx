import { readFileSync } from "node:fs"
import path from "node:path"
import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplatePayload, TemplatePreset } from "@/api/template"
import { body, byLabel, byText, chooseMenuItem, click, mountBuilder, press, selectField, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { JsonSchema } from "@/lib/templateCode"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateJson: vi.fn(),
  getTemplateSchema: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
}))

type Template = NonNullable<TemplatePayload["template"]>
type Variables = Record<string, Record<string, string>>
const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const schema = JSON.parse(readFileSync(path.join(folder, "plantilla.schema.json"), "utf8")) as JsonSchema
const official = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { variables: Variables; contenidos_predefinidos: unknown[] }
const text = (value: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
const withVariable = (key: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Facultad: " }, { type: "variable", attrs: { id: key, label: key } }] }] })
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [
    { id: "f1", key: "primero", label: "Primero", quien_llena: "carrera", content: withVariable("nombre_facultad") },
    { id: "f2", key: "segundo", label: "Segundo", quien_llena: "carrera", content: text("Texto del segundo") },
    { id: "f3", key: "tercero", label: "Tercero", quien_llena: "carrera", content: text("") },
  ] }],
}
const variables = Object.entries(official.variables).map(([key, variable]) => ({ key, label: variable.etiqueta!, sample: variable.ejemplo ?? "" }))
const presets: TemplatePreset[] = [
  { key: "identificacion", field_key: "primero", label: "Identificación institucional", quien_llena: "carrera", content: withVariable("nombre_facultad") },
  { key: "firmas", field_key: "segundo", label: "Firmas", quien_llena: "institucional", content: text("Firmas de la plantilla") },
]

const ribbon = (): HTMLElement => body().querySelector<HTMLElement>("[data-template-ribbon]")!
const openTab = async (name: string): Promise<void> => {
  const tab = [...ribbon().querySelectorAll<HTMLElement>('[role="tab"]')].find((item) => item.textContent?.trim() === name)
  expect(tab, name).toBeTruthy()
  fireEvent.mouseDown(tab!)
  await settle()
}
const panel = (): HTMLElement => body().querySelector<HTMLElement>("[data-template-data]")!
const dialog = (): HTMLElement => body().querySelector<HTMLElement>('[role="dialog"]')!
const control = <T extends HTMLElement = HTMLInputElement>(dotted: string): T => dialog().querySelector<T>(`[data-path="${dotted}"] input, [data-path="${dotted}"] select`)!
const change = async (dotted: string, value: string): Promise<void> => {
  fireEvent.change(control(dotted), { target: { value } })
  await settle()
}
const chooseSource = async (value: string): Promise<void> => {
  const select = control<HTMLSelectElement>("fuente")
  const option = [...select.options].find((item) => item.dataset.value === value)
  expect(option, value).toBeTruthy()
  fireEvent.change(select, { target: { value: option!.value } })
  await settle()
}
const row = (kind: "variable" | "preset", key: string): HTMLElement => panel().querySelector<HTMLElement>(`[data-${kind}="${key}"]`)!
const rowButton = (kind: "variable" | "preset", key: string, name: string): HTMLElement => [...row(kind, key).querySelectorAll<HTMLElement>("button")].find((button) => button.textContent?.trim() === name)!
const submit = async (): Promise<void> => {
  fireEvent.submit(dialog().querySelector("form")!)
  await settle()
}
const openData = async (): Promise<void> => {
  await openTab("Datos y contenidos")
  await settle()
}
const variableIds = (node: DocumentNode): unknown[] => [node.type === "variable" ? node.attrs?.id : undefined, ...(node.content ?? []).flatMap(variableIds)].filter(Boolean)

describe("TemplateVisualBuilder: pestaña «Datos y contenidos»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateJson).mockResolvedValue(structuredClone(official))
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    Object.defineProperty(Range.prototype, "getClientRects", { value: () => Object.assign([], { item: () => null }), configurable: true })
    Object.defineProperty(Range.prototype, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0), configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(Range.prototype, "getClientRects")
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect")
  })

  it("lista los datos automáticos y los contenidos predefinidos de la plantilla", async () => {
    await mountBuilder({ template, variables, presets })
    await openData()

    expect(templateApi.getTemplateJson).toHaveBeenCalledWith("t1")
    expect(row("variable", "nombre_facultad").textContent).toContain("Nombre de la facultad")
    expect(row("variable", "nombre_facultad").textContent).toContain("Identificación: facultad")
    expect(panel().querySelectorAll("[data-variable]")).toHaveLength(Object.keys(official.variables).length)
    expect(row("preset", "firmas").textContent).toContain("Segundo")
  })

  it("crea un dato y lo inserta en un campo con «Dato automático»", async () => {
    const { payload } = await mountBuilder({ template, variables, presets })
    await openData()
    await click(panel().querySelector("[data-variable-new]"))
    await change("etiqueta", "Sede de la carrera")
    await chooseSource("identificacion.campus_docente")
    await change("ejemplo", "Matriz")
    await submit()

    expect(payload().variables?.sede_de_la_carrera).toEqual({ etiqueta: "Sede de la carrera", fuente: "identificacion.campus_docente", ejemplo: "Matriz" })
    expect(Object.keys(payload().variables ?? {}).slice(0, -1)).toEqual(Object.keys(official.variables))

    await selectField("f3")
    await openTab("Insertar")
    await press(byLabel("Dato automático"))
    await chooseMenuItem("Sede de la carrera")

    expect(variableIds(payload().sections[0]!.fields[2]!.content as DocumentNode)).toEqual(["sede_de_la_carrera"])
    expect(body().querySelector("[data-unsaved]")).not.toBeNull()
  })

  it("cambiar el nombre de un dato conserva su clave y el contenido de los campos", async () => {
    const { payload } = await mountBuilder({ template, variables, presets })
    await openData()
    await click(rowButton("variable", "nombre_facultad", "Editar"))
    expect(control("clave")).toBeNull()
    await change("etiqueta", "Facultad de la carrera")
    await submit()

    expect(Object.keys(payload().variables ?? {})).toEqual(Object.keys(official.variables))
    expect(payload().variables?.nombre_facultad).toEqual({ ...official.variables.nombre_facultad, etiqueta: "Facultad de la carrera" })
    expect(payload().sections[0]!.fields[0]!.content).toEqual(withVariable("nombre_facultad"))
    expect(row("variable", "nombre_facultad").textContent).toContain("Facultad de la carrera")
  })

  it("no deja borrar un dato que se usa y dice dónde", async () => {
    const { payload } = await mountBuilder({ template, variables, presets })
    await openData()
    await click(rowButton("variable", "nombre_facultad", "Borrar"))

    const alert = row("variable", "nombre_facultad").querySelector('[role="alert"]')
    expect(alert?.textContent).toContain("No se puede borrar: se usa en")
    expect(alert?.textContent).toContain("el campo «Primero»")
    expect(alert?.textContent).toContain("el contenido predefinido «Identificación institucional»")
    expect(payload().variables).toBeUndefined()
    expect(row("variable", "nombre_facultad")).not.toBeNull()
  })

  it("borra un dato que nadie usa", async () => {
    const { payload } = await mountBuilder({ template, variables, presets })
    await openData()
    await click(rowButton("variable", "unidad_organizacion_curricular", "Borrar"))

    expect(payload().variables?.unidad_organizacion_curricular).toBeUndefined()
    expect(Object.keys(payload().variables ?? {})).toHaveLength(Object.keys(official.variables).length - 1)
  })

  it("marca el nombre que falta al aplicar, con el botón activo, y pone el foco en él", async () => {
    const { payload } = await mountBuilder({ template, variables, presets })
    await openData()
    await click(panel().querySelector("[data-variable-new]"))
    const apply = byText('[role="dialog"] button', "Aplicar") as HTMLButtonElement
    expect(apply.disabled).toBe(false)
    await submit()

    expect(dialog().querySelector('[data-path="etiqueta"]')?.textContent).toContain("Escriba el nombre del dato")
    expect(dialog().querySelector('[data-path="fuente"]')?.textContent).toContain("Elija de dónde sale el dato")
    expect(document.activeElement).toBe(control("etiqueta"))
    expect(payload().variables).toBeUndefined()
  })

  it("crea, renombra y borra contenidos predefinidos, y el nuevo se aplica a un campo", async () => {
    const { payload } = await mountBuilder({ template, variables, presets })
    await openData()
    await click(panel().querySelector("[data-preset-new]"))
    await change("etiqueta", "Texto base")
    await change("campo", "segundo")
    await submit()
    await click(rowButton("preset", "identificacion", "Editar"))
    await change("etiqueta", "Identificación")
    await submit()
    await click(rowButton("preset", "firmas", "Borrar"))

    expect(payload().presets).toEqual([
      { key: "identificacion", label: "Identificación", field: "primero" },
      { key: "texto_base", label: "Texto base", field: "segundo" },
    ])

    await selectField("f3")
    await openTab("Insertar")
    await press(byLabel("Contenido predefinido"))
    await chooseMenuItem("Texto base")
    expect(JSON.stringify(payload().sections[0]!.fields[2]!.content)).toContain("Texto del segundo")
  })

  it("un contenido predefinido pega siempre lo que su campo tiene ahora en el borrador", async () => {
    const { payload } = await mountBuilder({ template, variables, presets })
    await selectField("f3")
    await openTab("Insertar")
    await press(byLabel("Contenido predefinido"))
    await chooseMenuItem("Firmas")

    const pasted = JSON.stringify(payload().sections[0]!.fields[2]!.content)
    expect(pasted).toContain("Texto del segundo")
    expect(pasted).not.toContain("Firmas de la plantilla")
  })

  it("«Ir al campo» elige el campo de donde sale el contenido predefinido", async () => {
    await mountBuilder({ template, variables, presets })
    await openData()
    await click(rowButton("preset", "firmas", "Ir al campo"))

    expect(body().querySelector('[data-field="f2"]')?.getAttribute("data-selected")).toBe("true")
  })

  it("sin cambios no manda datos ni contenidos, y deshacer vuelve al borrador sin cambios", async () => {
    const { payload } = await mountBuilder({ template, variables, presets })
    await openData()
    expect(payload().variables).toBeUndefined()
    expect(payload().presets).toBeUndefined()
    expect(body().querySelector("[data-unsaved]")).toBeNull()

    await click(rowButton("preset", "firmas", "Borrar"))
    expect(payload().presets).toHaveLength(1)
    await click(byLabel("Deshacer"))
    expect(payload().presets).toBeUndefined()
    expect(row("preset", "firmas")).not.toBeNull()
  })

  it("«Guardar» manda los cambios por la revisión de impacto antes de guardar", async () => {
    await mountBuilder({ template, variables, presets })
    await openData()
    await click(rowButton("variable", "unidad_organizacion_curricular", "Borrar"))
    await click(byText("button", "Guardar"))

    const sent = vi.mocked(templateApi.getTemplateDraftImpact).mock.calls[0]![1] as templateApi.TemplateDraftPayload
    expect(sent.variables?.unidad_organizacion_curricular).toBeUndefined()
    expect(vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1]).toEqual(sent)
  })
})
