import { act, fireEvent } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { buttonIn, card, changedFields, mountForm, officialTemplate, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
const VARIABLES = [{ key: "firma_bibliotecario", label: "Firma de biblioteca", sample: "" }, { key: "nombre_asignatura", label: "Nombre de la asignatura", sample: "" }]
const untouched = (template: Template): TemplateDraftPayload =>
  draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), tables: NO_TABLES, variables: null, presets: null }, template.titleBlock.text)
const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const toolbar = (): HTMLElement => body().querySelector<HTMLElement>('[role="toolbar"][aria-label="Agregar a la plantilla"]')!
const textbox = (id: string): HTMLElement => card(id).querySelector<HTMLElement>('[role="textbox"]')!
const editorOf = (id: string): Editor => (textbox(id) as HTMLElement & { editor: Editor }).editor
const wait = async (ms: number): Promise<void> => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

describe("Tarjeta de texto fijo en el constructor", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    Object.defineProperty(Range.prototype, "getClientRects", { value: () => Object.assign([], { item: () => null }), configurable: true })
    Object.defineProperty(Range.prototype, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0), configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(Range.prototype, "getClientRects")
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect")
  })

  it("sin escribir, la revisión y la vista previa envían la plantilla oficial byte a byte, y la tarjeta muestra el editor", async () => {
    const template = officialTemplate()
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: template.sections, sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    const { payload } = await mountForm({ template, variables: VARIABLES })
    await pick(card("f-verificacion_bibliografia"))
    act(() => { editorOf("f-verificacion_bibliografia").commands.focus("end") })
    await wait(1000)
    expect(textbox("f-verificacion_bibliografia").textContent).toBe("Firma de biblioteca")
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
    expect(JSON.stringify(vi.mocked(templateApi.checkTemplateDraft).mock.calls.at(-1)![1])).toBe(JSON.stringify(untouched(template)))
    await pick(buttonIn(topBar(), "Vista previa")!)
    expect(JSON.stringify(vi.mocked(templateApi.previewTemplateDraft).mock.calls[0]![1])).toBe(JSON.stringify(untouched(template)))
  })

  it("en el constructor, «Texto con respuestas» muestra su editor y su texto, y elegirla no cambia nada", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template, variables: VARIABLES })
    await pick(card("f-correquisitos_asignatura"))
    await wait(1000)
    expect(card("f-correquisitos_asignatura").querySelector("[data-form-mixed]")).toBeTruthy()
    expect(textbox("f-correquisitos_asignatura").textContent).toContain("Ninguno")
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
  })

  it("escribir en el texto fijo cambia solo ese campo en el impacto y al guardar; «Deshacer» de la barra devuelve el editor y los bytes", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template, variables: VARIABLES })
    const editor = editorOf("f-verificacion_bibliografia")
    act(() => { editor.commands.focus("end") })
    for (const character of "Hola") act(() => { editor.commands.insertContent(character) })
    await settle()
    expect(changedFields(untouched(template), payload())).toEqual(["verificacion_bibliografia"])
    await pick(buttonIn(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
    expect(textbox("f-verificacion_bibliografia").textContent).toBe("Firma de biblioteca")
    await pick(buttonIn(topBar(), "Rehacer")!)
    expect(textbox("f-verificacion_bibliografia").textContent).toBe("Firma de bibliotecaHola")
    await pick(buttonIn(topBar(), "Guardar")!)
    const impact = vi.mocked(templateApi.getTemplateDraftImpact).mock.calls[0]![1] as TemplateDraftPayload
    expect(changedFields(untouched(template), impact)).toEqual(["verificacion_bibliografia"])
    expect(JSON.stringify(vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1])).toBe(JSON.stringify(impact))
  })

  it("«Agregar texto fijo» deja el cursor en el texto nuevo y se deshace de una vez", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template, variables: VARIABLES })
    await pick(card("f-objetivo_general"))
    await pick(buttonIn(toolbar(), "Agregar texto fijo")!)
    await wait(50)
    const created = body().querySelectorAll<HTMLElement>("[data-field-card]")[6]!.getAttribute("data-field-card")!
    expect(card(created).getAttribute("data-card-kind")).toBe("texto-fijo")
    expect(document.activeElement).toBe(textbox(created))
    await pick(buttonIn(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
    expect(buttonIn(topBar(), "Deshacer")!.disabled).toBe(true)
  })

  it("Ctrl+Z dentro del texto deshace una sola vez", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template, variables: VARIABLES })
    await typeName()
    const editor = editorOf("f-verificacion_bibliografia")
    act(() => { editor.commands.focus("end") })
    await wait(1500)
    for (const character of "Hola") act(() => { editor.commands.insertContent(character) })
    await settle()
    fireEvent.keyDown(textbox("f-verificacion_bibliografia"), { key: "z", ctrlKey: true })
    await settle()
    expect(changedFields(untouched(template), payload())).toEqual(["descripcion"])
    async function typeName(): Promise<void> {
      fireEvent.change(card("f-descripcion").querySelector("[data-card-name]")!, { target: { value: "Resumen" } })
      await settle()
    }
  })
})
