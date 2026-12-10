import { readFileSync } from "node:fs"
import path from "node:path"
import { act } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplatePreset } from "@/api/template"
import { body, chooseMenuItem, click, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, chooseInCardMenu, mountCard, mountForm, officialTemplate, openCardMenu, openSettings } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { draftPayload } from "@/components/domain/configuration/templateDraftState"
import { toast } from "@/lib/toast"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateForm: vi.fn(),
  saveTemplateForm: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
  setTemplateAiPermission: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const officialJson = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { contenidos_predefinidos: Array<{ clave: string; etiqueta: string; campo: string }> }
const official = officialTemplate()
const officialFields = official.sections.flatMap((section) => section.fields)
const presets: TemplatePreset[] = officialJson.contenidos_predefinidos.map((preset) => {
  const field = officialFields.find((item) => item.key === preset.campo)!
  return { key: preset.clave, field_key: preset.campo, label: preset.etiqueta, quien_llena: field.quien_llena, ...(field.teacher_only ? { teacher_only: true } : {}), content: field.content }
})
const serialized = (value: unknown): string => JSON.stringify(value)
const sentBodies = (mock: unknown): string[] => (mock as Mock).mock.calls.map((call) => serialized(call[1]))
const settings = (id: string): HTMLElement | null => body().querySelector<HTMLElement>(`[data-card-settings="${id}"]`)
const aiItem = (): HTMLElement => body().querySelector<HTMLElement>('[role="menu"] [data-card-ai]')!
const directPayload = async (fieldId: string, change: (draft: ReturnType<Awaited<ReturnType<typeof mountCard>>["draft"]>) => void): Promise<string> => {
  const direct = await mountCard({ template: official, fieldId })
  act(() => change(direct.draft()))
  await settle()
  const payload = serialized(direct.payload())
  direct.unmount()
  return payload
}
describe("Constructor en tarjetas: ajustes de la tarjeta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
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

  it("«El docente puede modificarlo» manda lo mismo que cambiarlo en el borrador, en un paso de deshacer", async () => {
    const id = "f-nombre_campus"
    const expected = await directPayload(id, (draft) => draft.setFieldFiller(id, "institucional"))

    const cards = await mountCard({ template: official, fieldId: id })
    const untouched = serialized(cards.payload())
    await chooseInCardMenu(id, "El docente puede modificarlo")

    expect(serialized(cards.payload())).toBe(expected)
    expect(expected).not.toBe(untouched)
    act(() => cards.draft().undo())
    expect(serialized(cards.payload())).toBe(untouched)
    expect(cards.draft().canUndo).toBe(false)
    cards.unmount()
  })

  it("«La IA puede leerlo» guarda al instante por su propia ruta, sin cambiar la plantilla", async () => {
    const cards = await mountCard({ template: official, fieldId: "f-descripcion" })
    const untouched = serialized(cards.payload())
    await openCardMenu("f-descripcion")
    expect([aiItem().getAttribute("aria-checked"), aiItem().getAttribute("aria-disabled")]).toEqual(["false", null])
    await click(aiItem())

    expect(vi.mocked(templateApi.setTemplateAiPermission).mock.calls).toEqual([["oficial", "f-descripcion", true]])
    expect(aiItem().getAttribute("aria-checked")).toBe("true")
    expect(toast.success).toHaveBeenLastCalledWith("La IA ya puede leer este campo.")
    expect(serialized(cards.payload())).toBe(untouched)
    expect(cards.draft().dirty).toBe(false)
    cards.unmount()
  })

  it("una tarjeta nueva pide guardar la plantilla antes de activar «La IA puede leerlo»", async () => {
    await mountForm({ template: official })
    await chooseInCardMenu("f-descripcion", "Duplicar")
    const created = [...body().querySelectorAll<HTMLElement>("[data-field-card]")].map((item) => item.dataset.fieldCard!).find((id) => !id.startsWith("f-"))
    expect(created).toBeTruthy()
    await openCardMenu(created!)

    expect([aiItem().getAttribute("aria-disabled"), aiItem().getAttribute("title")]).toEqual(["true", "Guarde la plantilla para activarlo"])
  })

  it("en el constructor, la tarjeta elegida recibe los contenidos predefinidos de la página", async () => {
    await mountForm({ template: official, presets })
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

  it("sin tocar nada, abrir y cerrar «Más ajustes…» deja las peticiones con la plantilla sin cambios", async () => {
    const expected = serialized(draftPayload({ sections: official.sections, title: official.titleBlock.text, layout: layoutOf(official.layout), style: styleDraftOf(templateRuntime().definition?.document), variables: null, presets: null }, official.titleBlock.text))

    const cards = await mountCard({ template: official, fieldId: "f-descripcion", presets })
    await openSettings("f-descripcion")
    expect(settings("f-descripcion")).toBeTruthy()
    await click(buttonIn(settings("f-descripcion")!, "Cerrar"))
    expect(settings("f-descripcion")).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900)
    })
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().save())

    expect(serialized(cards.payload())).toBe(expected)
    expect(sentBodies(templateApi.checkTemplateDraft).at(-1)).toBe(expected)
    expect(sentBodies(templateApi.getTemplateDraftImpact)).toEqual([expected])
    expect(sentBodies(templateApi.importTemplateJson)).toEqual([expected])
    expect(templateApi.setTemplateAiPermission).not.toHaveBeenCalled()
    cards.unmount()
  })
})
