import { readFileSync } from "node:fs"
import path from "node:path"
import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { AppliedTableCode, TemplatePayload } from "@/api/template"
import { body, click, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, mountCard, pick as choose } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { JsonSchema } from "@/lib/templateCode"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateBlockCode: vi.fn(),
  applyTemplateBlockCode: vi.fn(),
  getTemplateSchema: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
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
const unitsBlock = (definition as unknown as TemplateDefinitionPayload).blocks.unidades as BlockDefinition
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "plan", title: "Planificación", orientation: "portrait", fields: [
    { id: "f-identificacion", key: "campo_identificacion", label: "identificacion", quien_llena: "carrera" as const, content: { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "identificacion", props: {}, value: {} } }] } },
  ] }],
}

const GROUP = "campos.disability.campos"
const TYPE = `${GROUP}.type.visible_si`
const DESCRIPTION = `${GROUP}.description.visible_si`
const ANSWER = `${GROUP}.answer.visible_si`
const panel = (): HTMLElement => body().querySelector<HTMLElement>('[role="dialog"][data-card-more] [data-more-part="propiedades"]')!
const at = (dotted: string): HTMLElement => {
  const element = panel().querySelector<HTMLElement>(`[data-path="${dotted}"]`)
  expect(element, dotted).toBeTruthy()
  return element!
}
const select = (dotted: string, marker: string): HTMLSelectElement => at(dotted).querySelector<HTMLSelectElement>(`[${marker}]`)!
const shown = (dotted: string, marker: string): string | undefined => select(dotted, marker).selectedOptions[0]?.textContent ?? undefined
const labels = (dotted: string, marker: string): Array<string | null> => [...select(dotted, marker).options].map((option) => option.textContent)
const pick = async (dotted: string, marker: string, label: string): Promise<void> => {
  const option = [...select(dotted, marker).options].find((item) => item.textContent === label)
  expect(option, label).toBeTruthy()
  fireEvent.change(select(dotted, marker), { target: { value: option!.value } })
  await settle()
}
const radios = (dotted: string): HTMLElement[] => [...at(dotted).querySelectorAll<HTMLElement>('[role="radio"]')]
const radio = (dotted: string, label: string): HTMLElement => radios(dotted).find((item) => item.textContent === label)!
const checked = (dotted: string): string[] => radios(dotted).filter((item) => item.getAttribute("aria-checked") === "true").map((item) => item.textContent ?? "")
const openProperties = async (): Promise<void> => {
  await mountCard({ template, fieldId: "f-identificacion" })
  await choose(buttonIn(card("f-identificacion").querySelector<HTMLElement>("[data-card-simple]")!, "Más ajustes")!)
}
const retitle = async (title: string): Promise<void> => {
  fireEvent.change(at("titulo").querySelector("input")!, { target: { value: title } })
  await settle()
}
const apply = async (): Promise<void> => click(buttonIn(panel(), "Aplicar"))
const lastSent = (): Json => vi.mocked(templateApi.applyTemplateBlockCode).mock.calls.at(-1)![3] as Json
const group = (code: Json): Json => ((code.campos as Json).disability as Json).campos as Json
const original = (): Json => structuredClone(official.tablas.identificacion!)
const applied = (): AppliedTableCode => ({ kind: "identificacion", definition: { ...unitsBlock, label: "Otro título" }, fields: [], changed: true })

describe("«Más ajustes» de una tabla: «Mostrar solo si» de un dato en «Propiedades»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async () => ({ code: original(), catalog }))
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied() })
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("se arma con controles: el dato de la misma tabla, la prueba en español y la opción por su título", async () => {
    await openProperties()

    expect(at(TYPE).textContent).toContain("Mostrar solo si")
    expect(labels(TYPE, "data-condition-target")).toEqual(["Siempre", "Estudiantes con discapacidad", "Breve descripción"])
    expect(shown(TYPE, "data-condition-target")).toBe("Estudiantes con discapacidad")
    expect(labels(TYPE, "data-condition-test")).toEqual(["es", "está vacío", "no está vacío"])
    expect(shown(TYPE, "data-condition-test")).toBe("es")
    expect(checked(TYPE)).toEqual(["Sí"])
    for (const jargon of ["Editar en Código", "es_igual_a", "esta_vacio", "Para negar", "answer"]) expect(at(TYPE).textContent).not.toContain(jargon)
    expect(shown(ANSWER, "data-condition-target")).toBe("Siempre")
    expect(at(ANSWER).querySelector("[data-condition-test]")).toBeNull()

    await click(radio(TYPE, "No"))
    await pick(DESCRIPTION, "data-condition-test", "no está vacío")
    await pick(ANSWER, "data-condition-target", "Tipo de discapacidad")
    await apply()

    expect(group(lastSent()).type).toEqual({ ...(group(original()).type as Json), visible_si: { campo: "answer", es_igual_a: "no" } })
    expect(group(lastSent()).description).toEqual({ ...(group(original()).description as Json), visible_si: { campo: "answer", esta_vacio: false } })
    expect(group(lastSent()).answer).toEqual({ ...(group(original()).answer as Json), visible_si: { campo: "type", esta_vacio: false } })
  })

  it("un valor escrito sirve para un texto; un número ofrece además «es cero»", async () => {
    const numbered = original()
    group(numbered).count = { tipo: "número", titulo: "Cantidad" }
    vi.mocked(templateApi.getTemplateBlockCode).mockResolvedValue({ code: numbered, catalog })
    await openProperties()

    await pick(TYPE, "data-condition-target", "Cantidad")
    expect(labels(TYPE, "data-condition-test")).toEqual(["es", "está vacío", "no está vacío", "es cero", "no es cero"])
    await pick(TYPE, "data-condition-test", "es cero")
    await pick(DESCRIPTION, "data-condition-target", "Tipo de discapacidad")
    await pick(DESCRIPTION, "data-condition-test", "es")
    fireEvent.change(at(DESCRIPTION).querySelector<HTMLInputElement>("input[data-condition-value]")!, { target: { value: "Visual" } })
    await settle()
    await apply()

    expect(group(lastSent()).type).toMatchObject({ visible_si: { campo: "count", es_cero: true } })
    expect(group(lastSent()).description).toMatchObject({ visible_si: { campo: "type", es_igual_a: "Visual" } })
  })

  it("cambiar la condición y volver a la de antes deja el JSON de la discapacidad igual byte a byte", async () => {
    await openProperties()

    await click(radio(TYPE, "No"))
    await click(radio(TYPE, "Sí"))
    await pick(DESCRIPTION, "data-condition-test", "está vacío")
    await pick(DESCRIPTION, "data-condition-test", "es")
    await pick(DESCRIPTION, "data-condition-target", "Tipo de discapacidad")
    await pick(DESCRIPTION, "data-condition-target", "Estudiantes con discapacidad")
    expect(checked(DESCRIPTION)).toEqual(["Sí"])
    await retitle("Otro título")
    await apply()

    expect(JSON.stringify(lastSent())).toBe(JSON.stringify({ ...original(), titulo: "Otro título" }))
  })

  it("«Siempre» quita la condición del dato sin tocar lo demás", async () => {
    await openProperties()

    await pick(TYPE, "data-condition-target", "Siempre")
    expect(at(TYPE).querySelector("[data-condition-test]")).toBeNull()
    await apply()

    const type = { ...(group(original()).type as Json) }
    delete type.visible_si
    expect(JSON.stringify(group(lastSent()).type)).toBe(JSON.stringify(type))
    expect(JSON.stringify(group(lastSent()).description)).toBe(JSON.stringify(group(original()).description))
  })

  it("«Descartar» deja la condición como estaba y «Aplicar» no manda nada", async () => {
    await openProperties()

    await click(radio(TYPE, "No"))
    await pick(DESCRIPTION, "data-condition-target", "Siempre")
    await click(buttonIn(panel(), "Descartar"))
    expect(checked(TYPE)).toEqual(["Sí"])
    expect(shown(DESCRIPTION, "data-condition-target")).toBe("Estudiantes con discapacidad")
    await apply()

    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
  })
})
