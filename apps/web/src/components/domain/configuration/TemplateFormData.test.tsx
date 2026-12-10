import { readFileSync } from "node:fs"
import path from "node:path"
import { act, fireEvent, render } from "@testing-library/react"
import { createRef, useEffect, useEffectEvent, type RefObject } from "react"
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplatePayload } from "@/api/template"
import { TemplateFormMoreMenu } from "@/components/domain/configuration/TemplateFormMoreMenu"
import { body, byText, click, menuItems, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { useTemplateDraft, type TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { updateAppearance } from "@/composables/useAppearance"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import { downloadJson } from "@/lib/downloadJson"
import { readableJson } from "@/lib/readableJson"
import type { JsonSchema } from "@/lib/templateCode"
import { toast } from "@/lib/toast"
import { createWrapper } from "@/test/render"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateJson: vi.fn(),
  getTemplateSchema: vi.fn(),
  getTemplateForm: vi.fn(),
  saveTemplateForm: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  previewTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
}))
vi.mock("@/components/domain/configuration/TemplateCodeEditor", () => ({
  TemplateCodeEditor: ({ value, onChange, label, readOnly }: { value: string; onChange: (value: string) => void; label: string; readOnly?: boolean }) => (
    <textarea aria-label={label} value={value} disabled={readOnly} onChange={(event) => onChange(event.target.value)} />
  ),
}))
vi.mock("@/lib/downloadJson", () => ({ downloadJson: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
type Variables = Record<string, Record<string, string>>
const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const schema = JSON.parse(readFileSync(path.join(folder, "plantilla.schema.json"), "utf8")) as JsonSchema
const official = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { variables: Variables }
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

type HarnessProps = {
  template: Template
  locked: boolean
  draftRef: RefObject<TemplateDraft | null>
  onChanged: () => void
  onLeave: () => void
  onCardFocus: (id: string) => void
}

function Harness({ template, locked, draftRef, onChanged, onLeave, onCardFocus }: HarnessProps) {
  const draft = useTemplateDraft({ template, locked })
  const begin = useEffectEvent((): void => {
    if (!locked) draft.start()
  })
  useEffect(() => {
    begin()
  }, [])
  useEffect(() => {
    draftRef.current = draft
  })
  return (
    <>
      <div data-test-topbar>
        <TemplateFormMoreMenu draft={draft} locked={locked} onChanged={onChanged} onLeave={onLeave} />
      </div>
      {draft.sections.flatMap((section) => section.fields).map((field) => (
        <div key={field.id} data-field-card={field.id} onFocusCapture={() => onCardFocus(field.id)}>
          <input aria-label={`Nombre de ${field.key}`} defaultValue={field.label} />
        </div>
      ))}
    </>
  )
}

const mountCards = async (shown: Template, { locked = false }: { locked?: boolean } = {}) => {
  const draftRef = createRef<TemplateDraft | null>() as RefObject<TemplateDraft | null>
  const callbacks = { onChanged: vi.fn(), onLeave: vi.fn(), onCardFocus: vi.fn() }
  const view = render(<Harness template={shown} locked={locked} draftRef={draftRef} {...callbacks} />, { wrapper: createWrapper() })
  await settle()
  return { ...callbacks, draft: () => draftRef.current!, payload: () => draftRef.current!.payload(), unmount: view.unmount }
}

const serialized = (value: unknown): string => JSON.stringify(value)
const sentBodies = (mock: unknown): string[] => (mock as Mock).mock.calls.map((call) => serialized(call[1]))
const menuText = (): string[] => menuItems().map((item) => item.textContent!.trim())
const chooseItem = async (name: string): Promise<void> => {
  const item = menuItems().find((entry) => entry.textContent?.trim() === name)
  expect(item, name).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}
const jsonArea = (): HTMLTextAreaElement => body().querySelector<HTMLTextAreaElement>('[aria-label="JSON de la plantilla"]')!
const loadFile = async (content: unknown): Promise<void> => {
  const input = body().querySelector<HTMLInputElement>('[role="dialog"] input[type="file"]')!
  fireEvent.change(input, { target: { files: [new File([JSON.stringify(content)], "plantilla.json", { type: "application/json" })] } })
  await settle(8)
}
const applyJson = (): HTMLButtonElement => byText('[role="dialog"] button', "Aplicar y reemplazar") as HTMLButtonElement

describe("Constructor en tarjetas: «Más»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateJson).mockImplementation(async () => structuredClone(official))
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.getTemplateForm).mockReset().mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.saveTemplateForm).mockReset().mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: [], sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    Object.defineProperty(Range.prototype, "getClientRects", { value: () => Object.assign([], { item: () => null }), configurable: true })
    Object.defineProperty(Range.prototype, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0), configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    updateAppearance("light")
    localStorage.removeItem("appearance")
    Reflect.deleteProperty(Range.prototype, "getClientRects")
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect")
  })

  it("«Más» lleva «Plantilla como JSON» y el tema, y el JSON no es un botón a la vista", async () => {
    await mountCards(template)
    expect(byText("button", "Plantilla como JSON")).toBeUndefined()
    await press(byText("[data-test-topbar] button", "Más"))

    expect(menuText()).toEqual(["Plantilla como JSON", "Tema oscuro"])
  })

  it("«Plantilla como JSON» descarga, carga un archivo y aplica y reemplaza con el JSON cargado", async () => {
    const imported = { version: 1, secciones: [{ clave: "importada", titulo: "Importada", campos: [] }] }
    const cards = await mountCards(template)
    act(() => cards.draft().renameSection("s1", "Uno editado"))
    await settle()
    await press(byText("[data-test-topbar] button", "Más"))
    await chooseItem("Plantilla como JSON")

    expect(byText('[role="dialog"] h2', "Plantilla como JSON")).toBeTruthy()
    expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull()
    expect(jsonArea().value).toBe(readableJson(official))
    await click(byText('[role="dialog"] button', "Descargar"))
    expect(downloadJson).toHaveBeenCalledWith(readableJson(official), "plantilla-silabo.json")

    await loadFile(imported)
    expect(jsonArea().value).toBe(serialized(imported))
    expect(body().querySelector("[data-unsaved-warning]")?.textContent).toContain("Tiene cambios sin guardar en el editor: al aplicar el JSON se descartan.")
    await click(applyJson())
    expect(templateApi.importTemplateJson).not.toHaveBeenCalled()

    await click(body().querySelector("[data-discard-unsaved]"))
    await click(applyJson())
    expect(sentBodies(templateApi.getTemplateDraftImpact)).toEqual([serialized(imported)])
    expect(sentBodies(templateApi.importTemplateJson)).toEqual([serialized(imported)])
    expect(toast.success).toHaveBeenCalledWith("Plantilla actualizada desde el JSON")
    expect(cards.draft().editing).toBe(false)
    expect(cards.onChanged).toHaveBeenCalledTimes(1)
    expect(cards.onLeave).toHaveBeenCalledTimes(1)
  })

  it("«Más» cambia entre el tema oscuro y el claro", async () => {
    await mountCards(template)
    await press(byText("[data-test-topbar] button", "Más"))
    await chooseItem("Tema oscuro")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(localStorage.getItem("appearance")).toBe("dark")

    await press(byText("[data-test-topbar] button", "Más"))
    expect(menuText()).toContain("Tema claro")
    await chooseItem("Tema claro")
    expect(document.documentElement.classList.contains("dark")).toBe(false)
  })

  it("con un proceso abierto no se aplica un JSON", async () => {
    await mountCards(template, { locked: true })
    await press(byText("[data-test-topbar] button", "Más"))

    const json = menuItems().find((item) => item.textContent?.trim() === "Plantilla como JSON")
    expect(json?.hasAttribute("data-disabled")).toBe(true)
    expect(menuItems().find((item) => item.textContent?.trim() === "Tema oscuro")?.hasAttribute("data-disabled")).toBe(false)
  })
})
