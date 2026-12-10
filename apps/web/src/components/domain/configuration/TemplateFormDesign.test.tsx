import { act, fireEvent, render } from "@testing-library/react"
import { createRef, useEffect, useEffectEvent, type RefObject } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, click, openTemplateSettings, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { buttonIn, mountForm, officialTemplate, pick } from "@/components/domain/configuration/templateFormTesting"
import { TemplateFormDocumentSettings } from "@/components/domain/configuration/TemplateFormDocumentSettings"
import { useTemplateDraft, type TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { documentLayout, layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { toast } from "@/lib/toast"
import { createWrapper } from "@/test/render"
import type { DocumentStyle, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
type Logos = NonNullable<TemplatePayload["logos"]>

const official = (): Template => ({ ...officialTemplate(), layout: documentLayout(definition.document as unknown as DocumentStyle) })
const logos: Logos = { institution: "/institution.png", faculty: "/faculty.png", institution_size: { width: 120, height: 40 }, faculty_size: { width: 120, height: 40 } }
const untouched = (template: Template): TemplateDraftPayload =>
  draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), tables: NO_TABLES, variables: null, presets: null }, template.titleBlock.text)

function SettingsHarness({ template, locked, draftRef, onLogoChange }: { template: Template; locked: boolean; draftRef: RefObject<TemplateDraft | null>; onLogoChange: (logo: string) => void }) {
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
    <div data-form-topbar>
      <TemplateFormDocumentSettings draft={draft} logos={logos} onLogoChange={onLogoChange} />
    </div>
  )
}

const mountSettings = async ({ template = official(), locked = false }: { template?: Template; locked?: boolean } = {}) => {
  const draftRef = createRef<TemplateDraft | null>() as RefObject<TemplateDraft | null>
  const onLogoChange = vi.fn()
  render(<SettingsHarness template={template} locked={locked} draftRef={draftRef} onLogoChange={onLogoChange} />, { wrapper: createWrapper() })
  await settle()
  return { template, onLogoChange, draft: () => draftRef.current!, payload: () => draftRef.current!.payload() }
}

const dialog = (): HTMLElement => body().querySelector<HTMLElement>('[role="dialog"][data-form-settings]')!
const inDialog = (selector: string): HTMLElement => {
  const element = dialog().querySelector<HTMLElement>(selector)
  expect(element, selector).toBeTruthy()
  return element!
}
const blankAnswer = (): HTMLInputElement => inDialog("#template-style-empty_text") as HTMLInputElement
const pause = async (ms = 1100): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe("«Ajustes» de la plantilla", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("solo trae el logo y la respuesta en blanco, sin «Datos» ni el diseño que ya da el documento de Word", async () => {
    const { template, payload } = await mountSettings()
    await openTemplateSettings()

    expect(dialog().querySelector('[data-slot="dialog-title"]')!.textContent).toBe("Ajustes de la plantilla")
    expect([...dialog().querySelectorAll("[data-design-group] > legend")].map((legend) => legend.textContent?.trim())).toEqual(["Logo", "Respuesta en blanco"])
    expect(dialog().querySelector('[role="tab"]')).toBeNull()
    for (const gone of ["#template-style-paper", "#template-style-font_family", "#template-style-line_height", "#template-style-colors-title", "#template-style-title-alignment", "[data-form-data]"]) expect(dialog().querySelector(gone), gone).toBeNull()
    expect(blankAnswer().value).toBe(styleDraftOf(templateRuntime().definition?.document)!.empty_text)
    expect(dialog().textContent).toContain("Lo que sale en el documento cuando el docente no responde")

    await click(buttonIn(dialog(), "Listo")!)
    expect(body().querySelector('[role="dialog"][data-form-settings]')).toBeNull()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
  })

  it("«Respuesta en blanco» cambia solo ese texto del borrador, en un paso de deshacer", async () => {
    const { template, draft, payload } = await mountSettings()
    await openTemplateSettings()
    const base = untouched(template)

    fireEvent.change(blankAnswer(), { target: { value: "Sin información" } })
    await settle()
    await pause()

    expect(payload().document).toEqual({ ...base.document, empty_text: "Sin información" })
    expect(JSON.stringify({ ...payload(), document: null })).toBe(JSON.stringify({ ...base, document: null }))
    expect(draft().status).toBe("unsaved")
    act(() => draft().undo())
    await settle()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(base))
    expect(draft().canUndo).toBe(false)
  })

  it("«Cambiar logo» lo guarda al momento, lo muestra y no deja nada que deshacer", async () => {
    vi.mocked(templateApi.uploadTemplateLogo).mockResolvedValue({ message: "ok", logo: "/nuevo-logo.png" })
    const { template, draft, payload, onLogoChange } = await mountSettings()
    await openTemplateSettings()
    expect(inDialog('img[alt="Logo de la universidad"]').getAttribute("src")).toBe("/institution.png")
    const file = new File(["png"], "logo.png", { type: "image/png" })

    fireEvent.change(inDialog('input[type="file"][aria-label="Cambiar el logo de la universidad"]'), { target: { files: [file] } })
    await settle()

    expect(templateApi.uploadTemplateLogo).toHaveBeenCalledWith(template.id, file)
    expect(inDialog('img[alt="Logo de la universidad"]').getAttribute("src")).toBe("/nuevo-logo.png")
    expect(toast.success).toHaveBeenCalledWith("Logo actualizado")
    expect(onLogoChange).toHaveBeenCalledWith("/nuevo-logo.png")
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
    expect(draft().canUndo).toBe(false)
  })

  it("si el logo no se puede subir, lo dice en la misma ventana", async () => {
    vi.mocked(templateApi.uploadTemplateLogo).mockRejectedValue(new Error("falló"))
    await mountSettings()
    await openTemplateSettings()

    fireEvent.change(inDialog('input[type="file"][aria-label="Cambiar el logo de la universidad"]'), { target: { files: [new File(["png"], "logo.png", { type: "image/png" })] } })
    await settle()

    expect(dialog().textContent).toContain("No se pudo cambiar el logo")
    expect(inDialog('img[alt="Logo de la universidad"]').getAttribute("src")).toBe("/institution.png")
  })

  it("sin editar, «Ajustes» no se abre", async () => {
    await mountSettings({ locked: true })

    expect((body().querySelector("[data-form-settings-button]") as HTMLButtonElement).disabled).toBe(true)
  })
})

describe("TemplateFormBuilder: «Ajustes» en la barra", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!

  it("el logo nuevo de «Ajustes» sale en «Vista previa»", async () => {
    vi.mocked(templateApi.uploadTemplateLogo).mockResolvedValue({ message: "ok", logo: "/nuevo-logo.png" })
    const template = official()
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: template.sections, sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    await mountForm({ template, logos })

    expect(buttonIn(topBar(), "Diseño")).toBeUndefined()
    expect(buttonIn(topBar(), "Datos")).toBeUndefined()
    await openTemplateSettings()
    fireEvent.change(inDialog('input[type="file"][aria-label="Cambiar el logo de la universidad"]'), { target: { files: [new File(["png"], "logo.png", { type: "image/png" })] } })
    await settle()
    await click(buttonIn(dialog(), "Listo")!)
    await pick(buttonIn(topBar(), "Vista previa")!)
    expect(body().querySelector('[data-sheet] img[alt="Logo de la universidad"]')!.getAttribute("src")).toBe("/nuevo-logo.png")
  })
})
