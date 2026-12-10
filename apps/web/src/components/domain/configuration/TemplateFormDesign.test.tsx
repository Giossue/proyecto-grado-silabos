import { act, fireEvent, render } from "@testing-library/react"
import { createRef, useEffect, useEffectEvent, type RefObject } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, click, openTemplateSettings, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { buttonIn, mountForm, officialTemplate, pick } from "@/components/domain/configuration/templateFormTesting"
import { TemplateFormDesignButton } from "@/components/domain/configuration/TemplateFormDesign"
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
type Edit = { kind: "choose"; id: string; label: string } | { kind: "type"; id: string; value: string } | { kind: "toggle"; label: string }

const officialDocument = definition.document as unknown as DocumentStyle
const centimeters = (value: number): string => `${value.toFixed(1).replace(".", ",")} cm`
const points = (values: number[]) => values.map((value) => ({ value, label: `${value} pt` }))
const official = (): Template => ({
  ...officialTemplate(),
  layout: documentLayout(officialDocument),
  layoutOptions: {
    margins: definition.document.choices.margin_cm.map((value) => ({ value, label: centimeters(value) })),
    title_sizes: points(definition.document.choices.title),
    section_sizes: points(definition.document.choices.section),
    body_sizes: points(definition.document.choices.body),
  },
})
const logos: Logos = { institution: "/institution.png", faculty: "/faculty.png", institution_size: { width: 120, height: 40 }, faculty_size: { width: 120, height: 40 } }
const untouched = (template: Template): TemplateDraftPayload =>
  draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), tables: NO_TABLES, variables: null, presets: null }, template.titleBlock.text)
const withoutDocument = (payload: TemplateDraftPayload) => JSON.stringify({ ...payload, document: null, layout: null })
const pause = async (ms = 1100): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const EDITS: Edit[] = [
  { kind: "choose", id: "template-style-paper", label: "A4" },
  { kind: "choose", id: "template-style-orientation", label: "Horizontal" },
  { kind: "choose", id: "template-layout-margin_cm", label: "2,0 cm" },
  { kind: "choose", id: "template-style-font_family", label: "Georgia" },
  { kind: "choose", id: "template-layout-title_font_size", label: "16 pt" },
  { kind: "choose", id: "template-layout-section_font_size", label: "12 pt" },
  { kind: "choose", id: "template-layout-body_font_size", label: "10 pt" },
  { kind: "type", id: "template-style-line_height", value: "1.5" },
  { kind: "type", id: "template-style-paragraph_spacing_pt", value: "12" },
  { kind: "choose", id: "template-style-body-alignment", label: "Justificada" },
  { kind: "type", id: "template-style-empty_text", value: "Sin información" },
  { kind: "type", id: "template-style-colors-title", value: "#aa0000" },
  { kind: "toggle", label: "Sin color: Texto del encabezado" },
  { kind: "toggle", label: "Negrita del título" },
  { kind: "toggle", label: "Cursiva del título" },
  { kind: "choose", id: "template-style-title-alignment", label: "Derecha" },
  { kind: "toggle", label: "Negrita de los títulos de sección" },
  { kind: "choose", id: "template-style-section_title-alignment", label: "Centrada" },
]

const option = (label: string): Element | undefined => [...body().querySelectorAll('[role="option"]')].find((item) => item.textContent?.trim() === label)
const applyEdit = async (edit: Edit, find: (selector: string) => HTMLElement): Promise<void> => {
  if (edit.kind === "choose") {
    await press(find(`#${edit.id}`))
    await press(option(edit.label))
  } else if (edit.kind === "type") {
    fireEvent.change(find(`#${edit.id}`), { target: { value: edit.value } })
    await settle()
  } else {
    await click(find(`button[aria-label="${edit.label}"]`))
  }
}

function DesignHarness({ template, locked, draftRef, onLogoChange }: { template: Template; locked: boolean; draftRef: RefObject<TemplateDraft | null>; onLogoChange: (logo: string) => void }) {
  const draft = useTemplateDraft({ template, locked })
  const begin = useEffectEvent((): void => draft.start())
  useEffect(() => {
    begin()
  }, [])
  useEffect(() => {
    draftRef.current = draft
  })
  return <TemplateFormDesignButton draft={draft} options={template.layoutOptions} logos={logos} onLogoChange={onLogoChange} />
}

const mountDesign = async ({ template = official(), locked = false }: { template?: Template; locked?: boolean } = {}) => {
  const draftRef = createRef<TemplateDraft | null>() as RefObject<TemplateDraft | null>
  const onLogoChange = vi.fn()
  const view = render(<DesignHarness template={template} locked={locked} draftRef={draftRef} onLogoChange={onLogoChange} />, { wrapper: createWrapper() })
  await settle()
  return { template, onLogoChange, draft: () => draftRef.current!, payload: () => draftRef.current!.payload(), unmount: view.unmount }
}

const designButton = (): HTMLButtonElement => {
  const button = [...body().querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === "Diseño")
  expect(button, "Diseño").toBeTruthy()
  return button!
}
const dialog = (): HTMLElement => body().querySelector<HTMLElement>('[role="dialog"][data-form-design], [role="dialog"][data-form-settings]')!
const inDialog = (selector: string): HTMLElement => {
  const element = dialog().querySelector<HTMLElement>(selector)
  expect(element, selector).toBeTruthy()
  return element!
}
const openDesign = async (): Promise<void> => {
  await click(designButton())
  expect(dialog()).toBeTruthy()
}

describe("TemplateFormDesignButton: «Diseño del documento» en el constructor de tarjetas", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: [], sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("«Diseño» abre «Diseño del documento» con todos los grupos a la vista, sin menús que abrir", async () => {
    const { template, payload } = await mountDesign()
    await openDesign()

    expect(dialog().querySelector('[data-slot="dialog-title"]')!.textContent).toBe("Diseño del documento")
    expect(dialog().textContent).toContain("Los cambios se ven en «Vista previa»")
    expect([...dialog().querySelectorAll("[data-design-group] > legend")].map((legend) => legend.textContent?.trim())).toEqual(["Logo", "Página", "Fuente", "Párrafo", "Colores", "Títulos"])
    expect(dialog().querySelector("button[aria-haspopup='dialog']")).toBeNull()
    for (const id of ["template-style-paper", "template-style-orientation", "template-layout-margin_cm", "template-style-font_family", "template-layout-title_font_size", "template-layout-section_font_size", "template-layout-body_font_size", "template-style-line_height", "template-style-paragraph_spacing_pt", "template-style-body-alignment", "template-style-empty_text", "template-style-title-alignment", "template-style-section_title-alignment"]) inDialog(`#${id}`)
    for (const key of ["text", "title", "table_header_background", "table_header_text", "table_border", "empty_text"]) expect(inDialog(`#template-style-colors-${key}`)).toMatchObject({ type: "color" })
    expect(dialog().querySelector("#template-style-title-text")).toBeNull()

    await click([...dialog().querySelectorAll("button")].find((button) => button.textContent?.trim() === "Listo"))
    expect(body().querySelector('[role="dialog"][data-form-design]')).toBeNull()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
  })

  it("cada cambio de diseño cambia solo el diseño del borrador, con el valor elegido", async () => {
    const form = await mountDesign()
    await openDesign()
    const formPayloads: string[] = []
    for (const edit of EDITS) {
      await applyEdit(edit, inDialog)
      formPayloads.push(JSON.stringify(form.payload()))
      await pause()
    }
    const last = form.payload()
    const base = untouched(form.template)

    expect(last.document).toEqual({
      ...base.document,
      paper: "a4",
      orientation: "landscape",
      font_family: "Georgia",
      line_height: 1.5,
      paragraph_spacing_pt: 12,
      colors: { ...base.document!.colors, title: "#AA0000", table_header_text: null },
      title: { bold: false, italic: true, alignment: "right" },
      section_title: { bold: false, italic: false, alignment: "center" },
      body: { alignment: "justify" },
      empty_text: "Sin información",
    })
    expect(last.layout).toEqual({ margin_cm: 2, title_font_size: 16, section_font_size: 12, body_font_size: 10 })
    expect(withoutDocument(last)).toBe(withoutDocument(base))
    expect(new Set([JSON.stringify(base), ...formPayloads]).size).toBe(EDITS.length + 1)
  })

  it("cada cambio es un paso de deshacer y deshacer todo vuelve a lo guardado", async () => {
    const { template, draft, payload } = await mountDesign()
    await openDesign()
    const steps = [JSON.stringify(payload())]
    for (const edit of EDITS) {
      await applyEdit(edit, inDialog)
      steps.push(JSON.stringify(payload()))
      await pause()
    }
    expect(draft().status).toBe("unsaved")

    for (let step = EDITS.length - 1; step >= 0; step -= 1) {
      act(() => draft().undo())
      await settle()
      expect(JSON.stringify(payload())).toBe(steps[step])
    }
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
    expect(draft().status).toBe("saved")
    expect(draft().canUndo).toBe(false)
  })

  it("las peticiones de la plantilla oficial no cambian sin tocar ni después de deshacer; un cambio solo toca el diseño", async () => {
    const send = async (draft: () => TemplateDraft): Promise<string[]> => {
      vi.mocked(templateApi.checkTemplateDraft).mockClear()
      vi.mocked(templateApi.previewTemplateDraft).mockClear()
      vi.mocked(templateApi.getTemplateDraftImpact).mockClear()
      vi.mocked(templateApi.importTemplateJson).mockClear()
      await act(() => draft().check())
      await act(() => draft().togglePreview())
      act(() => draft().closePreview())
      await act(() => draft().save())
      await settle()
      return [
        vi.mocked(templateApi.checkTemplateDraft).mock.calls[0]![1],
        vi.mocked(templateApi.previewTemplateDraft).mock.calls[0]![1],
        vi.mocked(templateApi.getTemplateDraftImpact).mock.calls[0]![1],
        vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1],
      ].map((sent) => JSON.stringify(sent))
    }

    const untouchedRun = await mountDesign()
    const expected = JSON.stringify(untouched(untouchedRun.template))
    await openDesign()
    expect(await send(untouchedRun.draft)).toEqual([expected, expected, expected, expected])
    untouchedRun.unmount()

    const changedRun = await mountDesign()
    await openDesign()
    await applyEdit({ kind: "choose", id: "template-style-font_family", label: "Georgia" }, inDialog)
    const changed = await send(changedRun.draft)
    for (const sent of changed) {
      const parsed = JSON.parse(sent) as TemplateDraftPayload
      expect(parsed.document?.font_family).toBe("Georgia")
      expect(withoutDocument(parsed)).toBe(withoutDocument(untouched(changedRun.template)))
      expect({ ...parsed.document, font_family: officialDocument.font_family }).toEqual(untouched(changedRun.template).document)
    }
    changedRun.unmount()

    const undoneRun = await mountDesign()
    await openDesign()
    await applyEdit({ kind: "choose", id: "template-layout-margin_cm", label: "2,5 cm" }, inDialog)
    act(() => undoneRun.draft().undo())
    await settle()
    expect(await send(undoneRun.draft)).toEqual([expected, expected, expected, expected])
  })

  it("«Cambiar logo» lo guarda al momento, lo muestra y no deja nada que deshacer", async () => {
    vi.mocked(templateApi.uploadTemplateLogo).mockResolvedValue({ message: "ok", logo: "/nuevo-logo.png" })
    const { template, draft, payload, onLogoChange } = await mountDesign()
    await openDesign()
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
    await mountDesign()
    await openDesign()

    fireEvent.change(inDialog('input[type="file"][aria-label="Cambiar el logo de la universidad"]'), { target: { files: [new File(["png"], "logo.png", { type: "image/png" })] } })
    await settle()

    expect(dialog().textContent).toContain("No se pudo cambiar el logo")
    expect(inDialog('img[alt="Logo de la universidad"]').getAttribute("src")).toBe("/institution.png")
  })

  it("con la plantilla bloqueada «Diseño» no se abre", async () => {
    await mountDesign({ locked: true })

    expect(designButton().disabled).toBe(true)
  })
})

describe("TemplateFormBuilder: «Diseño» en «Ajustes» de la barra de las tarjetas", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!

  it("«Diseño» de «Ajustes» cambia el diseño del borrador y el logo nuevo sale en «Vista previa»", async () => {
    vi.mocked(templateApi.uploadTemplateLogo).mockResolvedValue({ message: "ok", logo: "/nuevo-logo.png" })
    const template = official()
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: template.sections, sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    const { payload } = await mountForm({ template, logos })
    const base = payload()

    expect(buttonIn(topBar(), "Diseño")).toBeUndefined()
    await openTemplateSettings("Diseño")
    await applyEdit(EDITS[1]!, inDialog)
    expect(payload().document).not.toEqual(base.document)
    expect(withoutDocument(payload())).toBe(withoutDocument(base))
    expect(topBar().textContent).toContain("Cambios sin guardar")

    fireEvent.change(inDialog('input[type="file"][aria-label="Cambiar el logo de la universidad"]'), { target: { files: [new File(["png"], "logo.png", { type: "image/png" })] } })
    await settle()
    await click(buttonIn(dialog(), "Listo")!)
    await pick(buttonIn(topBar(), "Vista previa")!)
    expect(body().querySelector('[data-sheet] img[alt="Logo de la universidad"]')!.getAttribute("src")).toBe("/nuevo-logo.png")
  })
})
