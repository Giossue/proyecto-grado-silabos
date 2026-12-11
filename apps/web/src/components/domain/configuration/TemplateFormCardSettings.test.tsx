import { readFileSync } from "node:fs"
import path from "node:path"
import { act } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplatePayload, TemplatePreset } from "@/api/template"
import { body, click, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { conditionSourcesBefore } from "@/components/domain/configuration/templateConditionSources"
import { buttonIn, card, chooseInCardMenu, mountCard, mountForm, officialTemplate, openCardMenu, openSettings, pick } from "@/components/domain/configuration/templateFormTesting"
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
const question: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: yesNo, value: null } as never }] }] }
const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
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

  it("«Texto inicial» abre un editor para escribir con qué empieza la respuesta del docente, y solo en «Párrafo»", async () => {
    const { draft } = await mountCard({ template: official, fieldId: "f-descripcion" })
    const shown = (): HTMLElement | null => card("f-descripcion").querySelector("[data-card-text]")
    expect(shown()).toBeNull()

    await chooseInCardMenu("f-descripcion", "Texto inicial")
    expect(shown()!.textContent).toContain("Texto inicial")
    expect(shown()!.querySelector('[aria-label="Negrita"]')).not.toBeNull()
    expect(shown()!.querySelector('[aria-label="Insertar tabla"]')).toBeNull()
    const editor = (shown()!.querySelector(".ProseMirror") as unknown as { editor: Editor }).editor
    await act(async () => {
      editor.commands.setContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "El código de ética" }] }] }, { emitUpdate: true })
    })
    const field = () => draft().sections.flatMap((section) => section.fields).find(({ id }) => id === "f-descripcion")!
    expect(JSON.stringify(field().texto_inicial)).toContain("El código de ética")

    await chooseInCardMenu("f-descripcion", "Texto inicial")
    expect(shown()).toBeNull()
    expect(field().texto_inicial).toBeUndefined()
  })

  it("«Texto inicial» no sale en las demás preguntas", async () => {
    await mountCard({ template: conditional, fieldId: "f1" })
    const menu = await openCardMenu("f1")
    expect(menu.textContent).not.toContain("Texto inicial")
  })

  it("la tarjeta elegida no muestra sus ajustes en el cuerpo: van en el menú «Ajustes», un icono junto al tipo de pregunta", async () => {
    await mountForm({ template: official, presets })
    await pick(card("f-descripcion"))

    const shown = card("f-descripcion")
    for (const text of HIDDEN_FROM_CARD) expect(shown.textContent, text).not.toContain(text)
    expect(shown.querySelector("[data-card-settings], [data-teacher-edits], [data-card-ai], [data-preset-tool], [data-condition-badge]")).toBeNull()
    const open = shown.querySelector<HTMLButtonElement>("[data-card-settings-open]")!
    expect(open.textContent!.trim()).toBe("")
    expect(open.getAttribute("aria-label")).toBe("Ajustes")
    expect(open.querySelector("svg")).toBeTruthy()
    expect(open.previousElementSibling!.querySelector("[data-card-type]")).not.toBeNull()

    const menu = await openCardMenu("f-descripcion")
    expect([...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')].map((item) => item.textContent!.trim())).toEqual(["Obligatoria", "El docente puede modificarlo", "La IA puede leerlo", "Ayuda para el docente", "Texto inicial", "Más ajustes…", "Duplicar", "Eliminar"])
    expect(settingsPanel()).toBeNull()
  })

  it("«Más ajustes…» abre una ventana con cada ajuste en una lista, en orden y con su explicación corta", async () => {
    await mountForm({ template: official, presets })
    await openSettings("f-descripcion")

    const panel = settingsPanel()!
    expect(panel.getAttribute("role")).toBe("dialog")
    expect(panel.querySelector("h2")!.textContent!.trim()).toBe("Ajustes de «Descripción»")
    expect(titles()).toEqual(["Contenido predefinido"])
    expect(hints()).toEqual(["Reemplaza el texto por uno guardado en «Datos»"])
    expect(panel.querySelector('[data-slot^="accordion"], [data-slot^="collapsible"], [role="tablist"]')).toBeNull()

    await click(buttonIn(panel, "Cerrar"))
    expect(settingsPanel()).toBeNull()
  })

  it("sin nombre la ventana dice «Ajustes de esta tarjeta»", async () => {
    const view = await mountCard({ template: official, fieldId: "f-descripcion", presets })
    act(() => view.draft().renameField("f-descripcion", ""))
    await openSettings("f-descripcion")
    expect(settingsPanel()!.querySelector("h2")!.textContent!.trim()).toBe("Ajustes de esta tarjeta")
  })

  it("con una condición, la tarjeta muestra una marca pequeña; sin condición no muestra nada", async () => {
    const view = await mountCard({ template: conditional, fieldId: "f2" })
    expect(card("f2").querySelector("[data-condition-tag]")).toBeNull()

    act(() => view.draft().setFieldCondition("f2", conditionSourcesBefore(view.draft().sections, "f2")[0]!, ["o1"]))
    await settle()
    const tag = card("f2").querySelector("[data-condition-tag]")!
    expect(tag.textContent!.trim()).toBe("Se muestra si: «Laboratorio» es «Sí»")
    expect(card("f2").querySelector("[data-condition-remove]")).toBeNull()

    view.unmount()

    const [section] = conditional.sections
    const stale = { ...conditional, sections: [{ ...section!, fields: section!.fields.map((field) => (field.id === "f2" ? { ...field, show_if: { response: "otra", options: ["o1"] } } : field)) }] }
    await mountCard({ template: stale, fieldId: "f2" })
    expect(card("f2").querySelector("[data-condition-tag]")!.textContent!.trim()).toBe("La pregunta de la condición ya no está antes de esta")
    await pick(card("f2").querySelector<HTMLElement>("[data-condition-remove]")!)
    expect(card("f2").querySelector("[data-condition-tag]")).toBeNull()
  })

  it("abrir y cerrar «Más ajustes…» sin tocar nada deja la plantilla idéntica y sin pasos de deshacer", async () => {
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
