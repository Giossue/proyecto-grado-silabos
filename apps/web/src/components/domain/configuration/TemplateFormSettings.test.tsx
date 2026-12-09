import { readFileSync } from "node:fs"
import path from "node:path"
import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import * as templateApi from "@/api/template"
import type { AppliedTableCode, TemplatePreset } from "@/api/template"
import { body, chooseMenuItem, click, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, cardButton, mountCard, mountForm, officialTemplate, openSettings, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import type { JsonSchema } from "@/lib/templateCode"
import { toast } from "@/lib/toast"
import { FIELD_FILLERS } from "@/types/configuration"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateBlockCode: vi.fn(),
  applyTemplateBlockCode: vi.fn(),
  getTemplateSchema: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  previewTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
  setTemplateAiPermission: vi.fn(),
}))
vi.mock("@/components/domain/configuration/TemplateCodeEditor", () => ({
  TemplateCodeEditor: ({ value, onChange, label, readOnly }: { value: string; onChange: (value: string) => void; label: string; readOnly?: boolean }) => (
    <textarea aria-label={label} value={value} disabled={readOnly} onChange={(event) => onChange(event.target.value)} />
  ),
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Json = Record<string, unknown>
type Root = () => ParentNode
const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const schema = JSON.parse(readFileSync(path.join(folder, "plantilla.schema.json"), "utf8")) as JsonSchema
const officialJson = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as {
  tablas: Record<string, Json>
  colores: Json
  estilos: Json
  contenidos_predefinidos: Array<{ clave: string; etiqueta: string; campo: string }>
}
const catalog = { colores: officialJson.colores, estilos: officialJson.estilos }
const official = officialTemplate()
const officialFields = official.sections.flatMap((section) => section.fields)
const presets: TemplatePreset[] = officialJson.contenidos_predefinidos.map((preset) => {
  const field = officialFields.find((item) => item.key === preset.campo)!
  return { key: preset.clave, field_key: preset.campo, label: preset.etiqueta, quien_llena: field.quien_llena, ...(field.teacher_only ? { teacher_only: true } : {}), content: field.content }
})
const blocks = (definition as unknown as TemplateDefinitionPayload).blocks
const appliedTable = (kind: string, label: string): AppliedTableCode => ({ kind, definition: { ...(blocks[kind] as BlockDefinition), label }, fields: [], changed: true })

const serialized = (value: unknown): string => JSON.stringify(value)
const sentBodies = (mock: unknown): string[] => (mock as Mock).mock.calls.map((call) => serialized(call[1]))
const settings = (id: string): HTMLElement | null => body().querySelector<HTMLElement>(`[data-card-settings="${id}"]`)
const fillerChoice = (root: ParentNode, label: string): HTMLElement | undefined =>
  [...root.querySelectorAll<HTMLElement>("[data-field-filler] [data-filler]")].find((item) => item.textContent?.trim() === label)
const fillerOn = (root: ParentNode): string | undefined => root.querySelector('[data-field-filler] [data-state="on"]')?.textContent?.trim()
const switches = (root: ParentNode): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>('[role="switch"]')]
const aiSwitch = (root: ParentNode): HTMLButtonElement | undefined => switches(root).find((control) => document.querySelector(`label[for="${control.id}"]`)?.textContent?.trim() === "La IA puede leerlo")
const described = (control: HTMLElement): string => (control.getAttribute("aria-describedby") ?? "").split(" ").map((id) => (id ? (document.getElementById(id)?.textContent ?? "") : "")).join(" ").trim()
const dialog = (): HTMLElement => body().querySelector<HTMLElement>('[role="dialog"]')!
const part = (name: string): HTMLElement => {
  const found = dialog().querySelector<HTMLElement>(`[data-more-part="${name}"]`)
  expect(found, name).toBeTruthy()
  return found!
}
const partTitles = (): string[] => [...dialog().querySelectorAll<HTMLElement>("[data-more-part] > h3")].map((heading) => heading.textContent!.trim())
const openMore = async (id: string): Promise<void> => {
  await pick(buttonIn(card(id).querySelector<HTMLElement>("[data-card-simple]")!, "Más ajustes")!)
}
const labelled = (root: Root, label: string): HTMLSelectElement | HTMLInputElement | HTMLTextAreaElement => {
  const found =
    root().querySelector<HTMLInputElement>(`[aria-label="${label}"]`) ??
    ([...root().querySelectorAll<HTMLLabelElement>("label")].find((item) => item.textContent?.trim() === label)?.control as HTMLInputElement | undefined)
  expect(found, label).toBeTruthy()
  return found!
}
const editCell = async (root: Root): Promise<void> => {
  await click(root().querySelector('[data-cell="0.0"]'))
  fireEvent.change(labelled(root, "Texto de la celda"), { target: { value: "Autores" } })
  await settle()
  await click(root().querySelector("[data-layout-apply]"))
}
const editCode = async (root: Root): Promise<void> => {
  const area = root().querySelector<HTMLTextAreaElement>("[data-block-code] textarea")!
  const code = JSON.parse(area.value) as Json
  fireEvent.change(area, { target: { value: JSON.stringify({ ...code, titulo: "Bibliografía de la asignatura" }, null, 2) } })
  await settle()
  await click(root().querySelector("[data-code-apply]"))
}
const directPayload = async (fieldId: string, change: (draft: ReturnType<Awaited<ReturnType<typeof mountCard>>["draft"]>) => void): Promise<string> => {
  const direct = await mountCard({ template: official, fieldId })
  act(() => change(direct.draft()))
  await settle()
  const payload = serialized(direct.payload())
  direct.unmount()
  return payload
}
const appliedCall = (): unknown[] => vi.mocked(templateApi.applyTemplateBlockCode).mock.calls.at(-1)!.slice(1)

describe("Constructor en tarjetas: ajustes de la tarjeta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async (_id, _draft, target) => ({ code: structuredClone(officialJson.tablas["table" in target ? target.table : ""] ?? {}), catalog }))
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: [], sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.getTemplateAiPermissions).mockImplementation(async () => ({
      fields: officialFields.map((field) => ({ id: field.id, key: field.key, readable: false, blocked_reason: field.quien_llena === "institucional" ? "Nadie lo llena: la IA no lo lee." : null })),
    }))
    vi.mocked(templateApi.setTemplateAiPermission).mockImplementation(async (_templateId, fieldId, readable) => ({
      message: readable ? "La IA ya puede leer este campo." : "La IA ya no lee este campo.",
      field: { id: fieldId, key: officialFields.find((field) => field.id === fieldId)!.key, readable, blocked_reason: null },
    }))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("«Ajustes» de la tarjeta muestra a la vista «¿Quién lo llena?», «La IA puede leerlo» y «Contenido predefinido»; las demás no", async () => {
    await mountForm({ template: official })
    expect(settings("f-descripcion")).toBeNull()

    await pick(card("f-descripcion"))
    expect(settings("f-descripcion")).toBeNull()
    await openSettings("f-descripcion")
    const shown = settings("f-descripcion")!
    expect(shown).toBeTruthy()
    expect(shown.closest('[role="menu"]')).toBeNull()
    expect(shown.textContent).toContain("¿Quién lo llena?")
    expect([...shown.querySelectorAll("[data-field-filler] [data-filler]")].map((item) => item.textContent!.trim())).toEqual(["Nadie (texto fijo)", "Docente"])
    expect(aiSwitch(shown)).toBeTruthy()
    expect(settings("f-objetivo_general")).toBeNull()
  })

  it("«¿Quién lo llena?» se cambia en tarjetas de todo tipo y manda lo mismo que cambiarlo en el borrador, en un paso de deshacer", async () => {
    const cases: Array<[string, string, string]> = [
      ["f-descripcion", "Docente", "Nadie (texto fijo)"],
      ["f-bibliografia", "Docente", "Nadie (texto fijo)"],
      ["f-asignatura", "Docente", "Nadie (texto fijo)"],
      ["f-verificacion_bibliografia", "Nadie (texto fijo)", "Docente"],
    ]
    for (const [id, before, after] of cases) {
      const expected = await directPayload(id, (draft) => draft.setFieldFiller(id, FIELD_FILLERS.find((item) => item.label === after)!.value))

      const cards = await mountCard({ template: official, fieldId: id })
      const untouched = serialized(cards.payload())
      await openSettings(id)
      expect(fillerOn(settings(id)!), id).toBe(before)
      await click(fillerChoice(settings(id)!, after))

      expect(serialized(cards.payload()), id).toBe(expected)
      expect(fillerOn(settings(id)!), id).toBe(after)
      act(() => cards.draft().undo())
      expect(serialized(cards.payload()), id).toBe(untouched)
      expect(cards.draft().canUndo, id).toBe(false)
      cards.unmount()
    }
  })

  it("«La IA puede leerlo» guarda al instante por su propia ruta, sin cambiar la plantilla", async () => {
    const cards = await mountCard({ template: official, fieldId: "f-descripcion" })
    const untouched = serialized(cards.payload())
    await openSettings("f-descripcion")
    const control = aiSwitch(settings("f-descripcion")!)!
    expect([control.getAttribute("aria-checked"), control.disabled]).toEqual(["false", false])
    await click(control)

    expect(vi.mocked(templateApi.setTemplateAiPermission).mock.calls).toEqual([["oficial", "f-descripcion", true]])
    expect(aiSwitch(settings("f-descripcion")!)!.getAttribute("aria-checked")).toBe("true")
    expect(toast.success).toHaveBeenLastCalledWith("La IA ya puede leer este campo.")
    expect(serialized(cards.payload())).toBe(untouched)
    expect(cards.draft().dirty).toBe(false)

    await click(fillerChoice(settings("f-descripcion")!, "Nadie (texto fijo)"))
    const blocked = aiSwitch(settings("f-descripcion")!)!
    expect([blocked.disabled, described(blocked)]).toEqual([true, "Nadie lo llena: la IA no lo lee"])
    cards.unmount()

    const fixed = await mountCard({ template: official, fieldId: "f-verificacion_bibliografia" })
    await openSettings("f-verificacion_bibliografia")
    const nobody = aiSwitch(settings("f-verificacion_bibliografia")!)!
    expect([nobody.disabled, described(nobody)]).toEqual([true, "Nadie lo llena: la IA no lo lee"])
    fixed.unmount()
  })

  it("una tarjeta nueva pide guardar la plantilla antes de activar «La IA puede leerlo»", async () => {
    await mountForm({ template: official })
    await pick(card("f-descripcion"))
    await pick(cardButton(card("f-descripcion"), "Duplicar")!)
    const created = [...body().querySelectorAll<HTMLElement>("[data-field-card]")].map((item) => item.dataset.fieldCard!).find((id) => !id.startsWith("f-"))
    expect(created).toBeTruthy()
    await pick(card(created!))
    await openSettings(created!)

    const control = aiSwitch(settings(created!)!)!
    expect([control.disabled, described(control)]).toEqual([true, "Guarde la plantilla para activarlo"])
  })

  it("en el constructor, la tarjeta elegida recibe los contenidos predefinidos de la página", async () => {
    await mountForm({ template: official, presets })
    await pick(card("f-descripcion"))
    await openSettings("f-descripcion")
    const tool = settings("f-descripcion")!.querySelector<HTMLButtonElement>("[data-preset-tool]")
    expect(tool?.textContent?.trim()).toBe("Contenido predefinido")
  })

  it("«Contenido predefinido» reemplaza el contenido igual que aplicarlo en el borrador y se deshace en un paso; sin contenidos no aparece", async () => {
    const expected = await directPayload("f-descripcion", (draft) => draft.applyPreset("f-descripcion", presets.find((preset) => preset.label === "Bibliografía verificada por")!))

    const cards = await mountCard({ template: official, fieldId: "f-descripcion", presets })
    const untouched = serialized(cards.payload())
    await openSettings("f-descripcion")
    const tool = settings("f-descripcion")!.querySelector<HTMLButtonElement>("[data-preset-tool]")!
    expect(tool.textContent!.trim()).toBe("Contenido predefinido")
    await press(tool)
    expect(body().querySelectorAll('[role="menuitem"]')).toHaveLength(presets.length)
    await chooseMenuItem("Bibliografía verificada por")

    expect(serialized(cards.payload())).toBe(expected)
    expect(serialized(cards.payload())).not.toBe(untouched)
    act(() => cards.draft().undo())
    expect(serialized(cards.payload())).toBe(untouched)
    expect(cards.draft().canUndo).toBe(false)
    cards.unmount()

    const plain = await mountCard({ template: official, fieldId: "f-descripcion" })
    await openSettings("f-descripcion")
    expect(settings("f-descripcion")!.querySelector("[data-preset-tool]")).toBeNull()
    plain.unmount()
  })

  it("«Más ajustes» reúne a la vista «Propiedades», «Diseño de tabla» y «Código», en ese orden", async () => {
    const cards = await mountCard({ template: official, fieldId: "f-unidades" })
    await openMore("f-unidades")

    expect(partTitles()).toEqual(["Propiedades", "Diseño de tabla", "Código"])
    expect(dialog().querySelector('[data-slot^="accordion"], [data-slot^="collapsible"], [role="tablist"]')).toBeNull()
    expect(part("tabla").querySelector("[data-layout-designer]")).toBeTruthy()
    expect(part("codigo").querySelector("[data-block-code] textarea")!.getAttribute("aria-label")).toBe("Código de Tabla «Distribución y planificación de las unidades»")

    const toCode = buttonIn(part("propiedades"), "Editar en Código")!
    expect(toCode).toBeTruthy()
    await click(toCode)
    expect(part("codigo").contains(document.activeElement)).toBe(true)
    cards.unmount()

    for (const id of ["f-asignatura", "f-indicadores_evaluacion"]) {
      const fixed = await mountCard({ template: official, fieldId: id })
      await openMore(id)
      expect(partTitles(), id).toEqual(["Propiedades", "Diseño de tabla", "Código"])
      expect(part("tabla").querySelector("[data-layout-designer]"), id).toBeTruthy()
      expect(part("codigo").querySelector("[data-block-code]"), id).toBeTruthy()
      fixed.unmount()
    }
  })

  it("«Diseño de tabla» en «Más ajustes» manda la celda cambiada, aplica la tabla que devuelve el servidor y se deshace en un paso", async () => {
    const table = appliedTable("bibliografia", "Bibliografía de la asignatura")
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table })
    const expected = await directPayload("f-bibliografia", (draft) => draft.applyTableCode(table))

    const cards = await mountCard({ template: official, fieldId: "f-bibliografia" })
    const untouched = serialized(cards.payload())
    await openMore("f-bibliografia")
    await editCell(() => part("tabla"))

    expect(vi.mocked(templateApi.applyTemplateBlockCode)).toHaveBeenCalledTimes(1)
    const [sentDraft, target, code, sentCatalog] = appliedCall()
    expect([serialized(sentDraft), target, sentCatalog]).toEqual([untouched, { table: "bibliografia" }, catalog])
    expect(serialized(code)).toContain('"Autores"')
    expect(serialized(cards.payload())).toBe(expected)
    expect(dialog()).toBeTruthy()
    act(() => cards.draft().undo())
    expect(serialized(cards.payload())).toBe(untouched)
    expect(cards.draft().canUndo).toBe(false)
    cards.unmount()
  })

  it("«Código» en «Más ajustes» manda el JSON editado, aplica la tabla que devuelve el servidor y se deshace en un paso", async () => {
    const table = appliedTable("bibliografia", "Bibliografía de la asignatura")
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table })
    const expected = await directPayload("f-bibliografia", (draft) => draft.applyTableCode(table))

    const cards = await mountCard({ template: official, fieldId: "f-bibliografia" })
    const untouched = serialized(cards.payload())
    await openMore("f-bibliografia")
    await editCode(() => part("codigo"))

    expect(vi.mocked(templateApi.applyTemplateBlockCode)).toHaveBeenCalledTimes(1)
    expect(appliedCall()).toEqual([JSON.parse(untouched), { table: "bibliografia" }, { ...officialJson.tablas.bibliografia, titulo: "Bibliografía de la asignatura" }, catalog])
    expect(serialized(cards.payload())).toBe(expected)
    act(() => cards.draft().undo())
    expect(serialized(cards.payload())).toBe(untouched)
    expect(cards.draft().canUndo).toBe(false)
    cards.unmount()
  })

  it("sin tocar nada, abrir y cerrar «Ajustes» y «Más ajustes» deja las peticiones con la plantilla sin cambios", async () => {
    const expected = serialized(draftPayload({ sections: official.sections, title: official.titleBlock.text, layout: layoutOf(official.layout), style: styleDraftOf(templateRuntime().definition?.document), tables: NO_TABLES, variables: null, presets: null }, official.titleBlock.text))

    const cards = await mountCard({ template: official, fieldId: "f-bibliografia", presets })
    await openSettings("f-bibliografia")
    expect(settings("f-bibliografia")).toBeTruthy()
    await click(buttonIn(settings("f-bibliografia")!, "Cerrar"))
    expect(settings("f-bibliografia")).toBeNull()
    await openMore("f-bibliografia")
    expect(part("codigo").querySelector("[data-block-code] textarea")).toBeTruthy()
    await click(buttonIn(dialog(), "Cerrar"))
    expect(body().querySelector('[role="dialog"]')).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900)
    })
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().save())

    expect(serialized(cards.payload())).toBe(expected)
    expect(sentBodies(templateApi.checkTemplateDraft).at(-1)).toBe(expected)
    expect(sentBodies(templateApi.previewTemplateDraft)).toEqual([expected])
    expect(sentBodies(templateApi.getTemplateDraftImpact)).toEqual([expected])
    expect(sentBodies(templateApi.importTemplateJson)).toEqual([expected])
    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(templateApi.setTemplateAiPermission).not.toHaveBeenCalled()
    cards.unmount()
  })
})
