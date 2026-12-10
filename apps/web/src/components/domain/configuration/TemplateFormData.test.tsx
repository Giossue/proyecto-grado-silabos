import { readFileSync } from "node:fs"
import path from "node:path"
import { act, fireEvent, render } from "@testing-library/react"
import { createRef, useEffect, useEffectEvent, type RefObject } from "react"
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplatePayload, TemplatePreset } from "@/api/template"
import { formVariables, TemplateFormDataButton } from "@/components/domain/configuration/TemplateFormData"
import { TemplateFormMoreMenu } from "@/components/domain/configuration/TemplateFormMoreMenu"
import { body, byText, click, menuItems, openTemplateSettings, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { mountForm, officialTemplate } from "@/components/domain/configuration/templateFormTesting"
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
type Root = () => ParentNode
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
const variables = Object.entries(official.variables).map(([key, variable]) => ({ key, label: variable.etiqueta!, sample: variable.ejemplo ?? "" }))
const presets: TemplatePreset[] = [
  { key: "identificacion", field_key: "primero", label: "Identificación institucional", quien_llena: "carrera", content: withVariable("nombre_facultad") },
  { key: "firmas", field_key: "segundo", label: "Firmas", quien_llena: "institucional", content: text("Firmas de la plantilla") },
]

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
        <TemplateFormDataButton draft={draft} presets={presets} />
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
const without = (payload: object, key: string): string => serialized({ ...payload, [key]: undefined })
const sentBodies = (mock: unknown): string[] => (mock as Mock).mock.calls.map((call) => serialized(call[1]))
const dataButton = (): HTMLButtonElement => byText("[data-test-topbar] button", "Datos") as HTMLButtonElement
const cardsPanel = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-data]")!
const form = (): HTMLFormElement => body().querySelector<HTMLFormElement>('[role="dialog"] form')!
const control = <T extends HTMLElement = HTMLInputElement>(dotted: string): T => form().querySelector<T>(`[data-path="${dotted}"] input, [data-path="${dotted}"] select`)!
const change = async (dotted: string, value: string): Promise<void> => {
  fireEvent.change(control(dotted), { target: { value } })
  await settle()
}
const submit = async (): Promise<void> => {
  fireEvent.submit(form())
  await settle()
}
const rowButton = (root: Root, kind: "variable" | "preset", key: string, name: string): HTMLElement =>
  [...root().querySelectorAll<HTMLElement>(`[data-${kind}="${key}"] button`)].find((button) => button.textContent?.trim() === name)!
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

const renameVariable = async (root: Root): Promise<void> => {
  await click(rowButton(root, "variable", "nombre_facultad", "Editar"))
  await change("etiqueta", "Facultad de la carrera")
  await submit()
}
const addVariable = async (root: Root): Promise<void> => {
  await click(root().querySelector("[data-variable-new]"))
  await change("etiqueta", "Sede de la carrera")
  fireEvent.change(control<HTMLSelectElement>("fuente"), { target: { value: [...control<HTMLSelectElement>("fuente").options].find((option) => option.dataset.value === "identificacion.campus_docente")!.value } })
  await settle()
  await submit()
}
const editPresets = async (root: Root): Promise<void> => {
  await click(root().querySelector("[data-preset-new]"))
  await change("etiqueta", "Texto base")
  await change("campo", "segundo")
  await submit()
  await click(rowButton(root, "preset", "identificacion", "Editar"))
  await change("etiqueta", "Identificación")
  await submit()
  await click(rowButton(root, "preset", "firmas", "Borrar"))
}

describe("Constructor en tarjetas: «Datos» y «Más»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateJson).mockImplementation(async () => structuredClone(official))
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.getTemplateForm).mockReset().mockResolvedValue({ formulario: { secciones: [] }, documento: { type: "doc", content: [] }, variables_sistema: [] })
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

  it("«Datos» muestra a la vista los datos automáticos y los contenidos predefinidos", async () => {
    await mountCards(template)
    expect(dataButton().disabled).toBe(false)
    await click(dataButton())

    expect(byText('[role="dialog"] h2', "Datos y contenidos")).toBeTruthy()
    expect(templateApi.getTemplateJson).toHaveBeenCalledWith("t1")
    expect(cardsPanel().querySelectorAll("[data-variable]")).toHaveLength(Object.keys(official.variables).length)
    expect(cardsPanel().querySelector('[data-variable="nombre_facultad"]')?.textContent).toContain("Nombre de la facultad")
    expect(cardsPanel().querySelector('[data-preset="firmas"]')?.textContent).toContain("Segundo")
    expect(cardsPanel().querySelector('[data-slot^="accordion"], [data-slot^="collapsible"]')).toBeNull()
  })

  it("editar un dato cambia solo los datos de lo que se guarda, y deshacer lo deja idéntico", async () => {
    const cards = await mountCards(template)
    const untouched = serialized(cards.payload())
    await click(dataButton())
    await renameVariable(cardsPanel)
    await addVariable(cardsPanel)

    expect(cards.payload().variables).toMatchObject({
      nombre_facultad: { etiqueta: "Facultad de la carrera" },
      sede_de_la_carrera: { etiqueta: "Sede de la carrera", fuente: "identificacion.campus_docente" },
    })
    expect(without(cards.payload(), "variables")).toBe(without(JSON.parse(untouched) as object, "variables"))
    expect(cardsPanel().querySelector('[data-variable="nombre_facultad"]')?.textContent).toContain("Facultad de la carrera")
    expect(formVariables(cards.draft(), variables)?.map((variable) => variable.key)).toContain("sede_de_la_carrera")
    expect(cards.draft().dirty).toBe(true)

    act(() => cards.draft().undo())
    act(() => cards.draft().undo())
    expect(serialized(cards.payload())).toBe(untouched)
    expect(cards.draft().dirty).toBe(false)
    expect(formVariables(cards.draft(), variables)).toBe(variables)
  })

  it("no deja borrar un dato que se usa y dice dónde", async () => {
    const cards = await mountCards(template)
    await click(dataButton())
    await click(rowButton(cardsPanel, "variable", "nombre_facultad", "Borrar"))

    const alert = cardsPanel().querySelector('[data-variable="nombre_facultad"] [role="alert"]')
    expect(alert?.textContent).toContain("el campo «Primero»")
    expect(alert?.textContent).toContain("el contenido predefinido «Identificación institucional»")
    expect(cards.payload().variables).toBeUndefined()
  })

  it("editar contenidos predefinidos cambia solo los contenidos de lo que se guarda, y deshacer lo deja idéntico", async () => {
    const cards = await mountCards(template)
    const untouched = serialized(cards.payload())
    await click(dataButton())
    await editPresets(cardsPanel)

    expect(cards.payload().presets).toEqual([
      { key: "identificacion", label: "Identificación", field: "primero" },
      { key: "texto_base", label: "Texto base", field: "segundo" },
    ])
    expect(without(cards.payload(), "presets")).toBe(without(JSON.parse(untouched) as object, "presets"))

    act(() => cards.draft().undo())
    act(() => cards.draft().undo())
    act(() => cards.draft().undo())
    expect(serialized(cards.payload())).toBe(untouched)
  })

  it("«Ir al campo» cierra «Datos» y lleva a la tarjeta del campo", async () => {
    const cards = await mountCards(template)
    await click(dataButton())
    await click(rowButton(cardsPanel, "preset", "firmas", "Ir al campo"))

    expect(cardsPanel()).toBeNull()
    expect(cards.onCardFocus).toHaveBeenLastCalledWith("f2")
    expect(document.activeElement).toBe(body().querySelector('[aria-label="Nombre de segundo"]'))
  })

  it("en el constructor, «Ir al campo» abre la sección plegada del campo y elige su tarjeta", async () => {
    const [first] = template.sections
    const split: Template = {
      ...template,
      sections: [
        { ...first!, fields: first!.fields.filter((field) => field.id !== "f2") },
        { ...first!, id: "s2", key: "dos", title: "Dos", fields: first!.fields.filter((field) => field.id === "f2") },
      ],
    }
    await mountForm({ template: split, variables, presets })
    const sectionBody = (): HTMLElement => body().querySelector<HTMLElement>('[data-field-card="f2"]')!.closest<HTMLElement>("[data-section-body]")!
    expect(sectionBody().hidden).toBe(true)
    await openTemplateSettings("Datos")
    await click(rowButton(cardsPanel, "preset", "firmas", "Ir al campo"))

    expect(sectionBody().hidden).toBe(false)
    expect(document.activeElement?.closest('[data-field-card="f2"]')).toBeTruthy()
  })

  it("sin tocar nada, abrir «Datos» no cambia las peticiones de la plantilla oficial", async () => {
    const official = officialTemplate()
    const cards = await mountCards(official)
    const untouched = serialized(cards.payload())
    await click(dataButton())
    await click(body().querySelector('[role="dialog"] [data-slot="dialog-close-x"]'))
    expect(cardsPanel()).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900)
    })
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().save())

    expect(serialized(cards.payload())).toBe(untouched)
    expect(sentBodies(templateApi.checkTemplateDraft).at(-1)).toBe(untouched)
    expect(sentBodies(templateApi.previewTemplateDraft)).toEqual([untouched])
    expect(sentBodies(templateApi.getTemplateDraftImpact)).toEqual([untouched])
    expect(sentBodies(templateApi.importTemplateJson)).toEqual([untouched])
  })

  it("en el constructor, «Datos» está en «Ajustes» de la barra, sin «Más», y recibe los contenidos predefinidos de la página", async () => {
    await mountForm({ template, variables, presets })
    const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
    const inBar = (label: string): HTMLButtonElement | undefined => [...topBar().querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === label)

    expect(inBar("Datos")).toBeUndefined()
    expect(inBar("Más")).toBeUndefined()
    await openTemplateSettings("Datos")
    expect(cardsPanel().querySelector('[data-preset="firmas"]')?.textContent).toContain("Segundo")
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

  it("con un proceso abierto no se editan los datos ni se aplica un JSON", async () => {
    await mountCards(template, { locked: true })
    expect(dataButton().disabled).toBe(true)
    await press(byText("[data-test-topbar] button", "Más"))

    const json = menuItems().find((item) => item.textContent?.trim() === "Plantilla como JSON")
    expect(json?.hasAttribute("data-disabled")).toBe(true)
    expect(menuItems().find((item) => item.textContent?.trim() === "Tema oscuro")?.hasAttribute("data-disabled")).toBe(false)
  })
})
