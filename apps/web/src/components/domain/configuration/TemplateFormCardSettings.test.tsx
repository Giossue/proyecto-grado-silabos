import { readFileSync } from "node:fs"
import path from "node:path"
import { act } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplatePayload, TemplatePreset } from "@/api/template"
import { body, click, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { conditionSourcesBefore } from "@/components/domain/configuration/templateConditionSources"
import { buttonIn, card, changedFields, mountCard, mountForm, officialTemplate, openSettings, pick } from "@/components/domain/configuration/templateFormTesting"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  checkTemplateDraft: vi.fn(),
  previewTemplateDraft: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
  setTemplateAiPermission: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
type Field = Template["sections"][number]["fields"][number]

const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const officialJson = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { contenidos_predefinidos: Array<{ clave: string; etiqueta: string; campo: string }> }
const official = officialTemplate()
const officialFields = official.sections.flatMap((section) => section.fields)
const presets: TemplatePreset[] = officialJson.contenidos_predefinidos.map((preset) => {
  const field = officialFields.find((item) => item.key === preset.campo)!
  return { key: preset.clave, field_key: preset.campo, label: preset.etiqueta, quien_llena: field.quien_llena, content: field.content }
})

const yesNo = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }]
const question: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "¿Usa laboratorio? " }, { type: "response", attrs: { kind: "una", options: yesNo, value: null } as never }] }] }
const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Técnicas" }] }] }
const conditional: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [
    { id: "f1", key: "laboratorio", label: "Laboratorio", quien_llena: "carrera", content: question } as Field,
    { id: "f2", key: "tecnicas", label: "Técnicas", quien_llena: "carrera", content: plain } as Field,
  ] }],
}

const HIDDEN_FROM_CARD = ["El docente puede modificarlo", "La IA puede leerlo", "Contenido predefinido", "Con formato", "Mostrar solo si…"]
const settingsPanel = (): HTMLElement | null => body().querySelector<HTMLElement>("[data-card-settings]")
const items = (): HTMLElement[] => [...settingsPanel()!.querySelectorAll<HTMLElement>("[data-setting]")]
const titles = (): string[] => items().map((item) => item.querySelector("[data-setting-title]")!.textContent!.trim())
const hints = (): string[] => items().map((item) => item.querySelector("[data-setting-hint]")!.textContent!.trim())

describe("«Ajustes» de la tarjeta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateAiPermissions).mockImplementation(async () => ({
      fields: officialFields.map((field) => ({ id: field.id, key: field.key, readable: false, blocked_reason: field.quien_llena === "institucional" ? "Nadie lo llena: la IA no lo lee." : null })),
    }))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("la tarjeta elegida ya no muestra en su cuerpo «El docente puede modificarlo», «La IA puede leerlo», «Contenido predefinido», «Con formato» ni «Mostrar solo si…»; su pie lleva «Ajustes» como icono justo antes de «Más»", async () => {
    await mountForm({ template: official, presets })
    await pick(card("f-descripcion"))

    const shown = card("f-descripcion")
    for (const text of HIDDEN_FROM_CARD) expect(shown.textContent, text).not.toContain(text)
    expect(shown.querySelector("[data-card-settings], [data-field-filler], [data-card-ai], [data-preset-tool], [data-card-format], [data-condition-badge]")).toBeNull()
    const footer = shown.querySelector<HTMLElement>("[data-card-actions]")!
    const open = footer.querySelector<HTMLButtonElement>("[data-card-settings-open]")!
    expect(open.textContent!.trim()).toBe("")
    expect(open.getAttribute("aria-label")).toBe("Ajustes")
    expect(open.querySelector("svg")).toBeTruthy()
    const order = [...footer.querySelectorAll<HTMLElement>('button[aria-label], [data-card-required]')].map((item) => item.getAttribute("aria-label") ?? "Obligatoria")
    expect(order).toEqual(["Duplicar", "Eliminar", "Obligatoria", "Ajustes", "Más"])
    expect(settingsPanel()).toBeNull()
  })

  it("«Ajustes» abre una ventana con cada ajuste en una lista, en orden y con su explicación corta", async () => {
    await mountForm({ template: official, presets })
    await openSettings("f-descripcion")

    const panel = settingsPanel()!
    expect(panel.getAttribute("role")).toBe("dialog")
    expect(panel.querySelector("h2")!.textContent!.trim()).toBe("Ajustes de «Descripción»")
    expect(titles()).toEqual(["El docente puede modificarlo", "La IA puede leerlo", "Mostrar solo si…", "Con formato", "Contenido predefinido"])
    expect(hints()).toEqual([
      "Apagado, el texto sale igual en todos los sílabos",
      "El asistente del docente puede leer este campo",
      "Muestra este campo solo cuando otra respuesta cumple una condición",
      "Permite negrita, cursiva y listas",
      "Reemplaza el texto por uno guardado en «Datos»",
    ])
    expect(panel.querySelector('[data-slot^="accordion"], [data-slot^="collapsible"], [role="tablist"]')).toBeNull()

    await click(buttonIn(panel, "Cerrar"))
    expect(settingsPanel()).toBeNull()
  })

  it("sin nombre la ventana dice «Ajustes de esta tarjeta»; «Con formato» solo sale en «Párrafo»", async () => {
    await mountForm({ template: official })
    await openSettings("f-verificacion_bibliografia")
    expect(settingsPanel()!.querySelector("h2")!.textContent!.trim()).toBe("Ajustes de esta tarjeta")
    expect(titles()).not.toContain("Con formato")
    await click(buttonIn(settingsPanel()!, "Cerrar"))

    await openSettings("f-objetivos_especificos")
    expect(titles()).toEqual(["El docente puede modificarlo", "La IA puede leerlo", "Mostrar solo si…"])
  })

  it("con una condición, la tarjeta muestra una marca pequeña que abre «Ajustes»; sin condición no muestra nada", async () => {
    const view = await mountCard({ template: conditional, fieldId: "f2" })
    expect(card("f2").querySelector("[data-condition-tag]")).toBeNull()

    act(() => view.draft().setFieldCondition("f2", conditionSourcesBefore(view.draft().sections, "f2")[0]!, ["o1"]))
    await settle()
    const tag = card("f2").querySelector<HTMLButtonElement>("[data-condition-tag]")!
    expect(tag.textContent!.trim()).toBe("Se muestra si: «Usa laboratorio» es «Sí»")
    expect(card("f2").querySelector("[data-condition-badge]")).toBeNull()

    await pick(tag)
    expect(settingsPanel()).toBeTruthy()
    expect(settingsPanel()!.querySelector("[data-condition-badge]")!.textContent!.trim()).toBe("Se muestra si: «Usa laboratorio» es «Sí»")
  })

  it("«Con formato» en «Ajustes» cambia solo ese campo, en un paso de deshacer", async () => {
    const view = await mountCard({ template: official, fieldId: "f-descripcion" })
    const untouched = view.payload()

    const control = (await openSettings("f-descripcion")).querySelector<HTMLButtonElement>("[data-card-format]")!
    expect(control.getAttribute("aria-checked")).toBe("true")
    await click(control)

    expect(changedFields(untouched, view.payload())).toEqual(["descripcion"])
    expect(settingsPanel()!.querySelector("[data-card-format]")!.getAttribute("aria-checked")).toBe("false")
    act(() => view.draft().undo())
    expect(JSON.stringify(view.payload())).toBe(JSON.stringify(untouched))
    expect(view.draft().canUndo).toBe(false)
    view.unmount()
  })

  it("abrir y cerrar «Ajustes» sin tocar nada deja la plantilla idéntica y sin pasos de deshacer", async () => {
    const view = await mountCard({ template: official, fieldId: "f-descripcion", presets })
    const untouched = JSON.stringify(view.payload())

    await openSettings("f-descripcion")
    expect(settingsPanel()).toBeTruthy()
    await click(buttonIn(settingsPanel()!, "Cerrar"))
    expect(settingsPanel()).toBeNull()

    expect(JSON.stringify(view.payload())).toBe(untouched)
    expect(view.draft().canUndo).toBe(false)
    expect(view.draft().dirty).toBe(false)
    expect(templateApi.setTemplateAiPermission).not.toHaveBeenCalled()
    view.unmount()
  })
})
