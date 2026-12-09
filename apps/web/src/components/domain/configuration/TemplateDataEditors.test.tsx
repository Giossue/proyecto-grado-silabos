import { readFileSync } from "node:fs"
import path from "node:path"
import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplatePayload, TemplatePreset } from "@/api/template"
import { body, byText, chooseMenuItem, click, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { card, mountForm, openSettings, pick } from "@/components/domain/configuration/templateFormTesting"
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

const panel = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-data]")!
const dialog = (): HTMLElement => [...body().querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1)!
const control = <T extends HTMLElement = HTMLInputElement>(dotted: string): T => dialog().querySelector<T>(`[data-path="${dotted}"] input, [data-path="${dotted}"] select`)!
const change = async (dotted: string, value: string): Promise<void> => {
  fireEvent.change(control(dotted), { target: { value } })
  await settle()
}
const row = (kind: "variable" | "preset", key: string): HTMLElement => panel().querySelector<HTMLElement>(`[data-${kind}="${key}"]`)!
const rowButton = (kind: "variable" | "preset", key: string, name: string): HTMLElement => [...row(kind, key).querySelectorAll<HTMLElement>("button")].find((button) => button.textContent?.trim() === name)!
const submit = async (): Promise<void> => {
  fireEvent.submit(dialog().querySelector("form")!)
  await settle()
}
const mount = () => mountForm({ template, variables, presets })
const openData = async (): Promise<void> => {
  await click(byText("[data-form-topbar] button", "Datos"))
}
const closeData = async (): Promise<void> => {
  fireEvent.keyDown(document.activeElement ?? body(), { key: "Escape" })
  await settle()
}
const applyPresetTo = async (fieldId: string, name: string): Promise<void> => {
  await pick(card(fieldId))
  const settings = await openSettings(fieldId)
  await press(settings.querySelector("[data-preset-tool]"))
  await chooseMenuItem(name)
}
const contentOf = (payload: templateApi.TemplateDraftPayload, index: number): string => JSON.stringify(payload.sections[0]!.fields[index]!.content)

describe("Constructor en tarjetas: datos del sistema y contenidos predefinidos", () => {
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

  it("borra un dato que nadie usa", async () => {
    const { payload } = await mount()
    await openData()
    await click(rowButton("variable", "unidad_organizacion_curricular", "Borrar"))

    expect(payload().variables?.unidad_organizacion_curricular).toBeUndefined()
    expect(Object.keys(payload().variables ?? {})).toHaveLength(Object.keys(official.variables).length - 1)
  })

  it("marca el nombre que falta al aplicar, con el botón activo, y pone el foco en él", async () => {
    const { payload } = await mount()
    await openData()
    await click(panel().querySelector("[data-variable-new]"))
    const apply = [...dialog().querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Aplicar")!
    expect(apply.disabled).toBe(false)
    await submit()

    expect(dialog().querySelector('[data-path="etiqueta"]')?.textContent).toContain("Escriba el nombre del dato")
    expect(dialog().querySelector('[data-path="fuente"]')?.textContent).toContain("Elija de dónde sale el dato")
    expect(document.activeElement).toBe(control("etiqueta"))
    expect(payload().variables).toBeUndefined()
  })

  it("un contenido predefinido creado en «Datos» se ofrece en la tarjeta y pega el contenido de su campo", async () => {
    const { payload } = await mount()
    await openData()
    await click(panel().querySelector("[data-preset-new]"))
    await change("etiqueta", "Texto base")
    await change("campo", "segundo")
    await submit()
    await closeData()

    await applyPresetTo("f3", "Texto base")
    expect(contentOf(payload(), 2)).toContain("Texto del segundo")
  })

  it("un contenido predefinido pega siempre lo que su campo tiene ahora en el borrador", async () => {
    const { payload } = await mount()
    await applyPresetTo("f3", "Firmas")

    expect(contentOf(payload(), 2)).toContain("Texto del segundo")
    expect(contentOf(payload(), 2)).not.toContain("Firmas de la plantilla")
  })
})
