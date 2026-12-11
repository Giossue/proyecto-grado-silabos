import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, chooseInCardMenu, confirmRemove, mountForm, openMenu, pick, removeDialog, sectionCard, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import { toast } from "@/lib/toast"
import { templateEditorState } from "@/state/templateEditor"
import { emptyDocument } from "@/types/configuration"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>

const field = (id: string, label: string) => ({ id, key: id, label, quien_llena: "carrera" as const, content: emptyDocument() })
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [
    { id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [field("f1", "Primero"), field("f2", "Segundo")] },
    { id: "s2", key: "dos", title: "Dos", orientation: "portrait", fields: [] },
  ],
}

const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const status = (): string => body().querySelector("[data-save-status]")!.textContent!.trim()
const saveButton = (): HTMLButtonElement => buttonIn(topBar(), "Guardar")!
const shortcut = async (key: string, shiftKey = false): Promise<void> => {
  fireEvent.keyDown(body(), { key, ctrlKey: true, shiftKey })
  await settle()
}
const fieldKeys = (payload: TemplateDraftPayload, index: number): string[] => payload.sections[index]!.fields.map((item) => item.key)
describe("TemplateFormBuilder: guardar, secciones, teclado y vista previa", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("«Guardar» está apagado sin cambios y Ctrl+S solo guarda si hay cambios", async () => {
    const { payload } = await mountForm({ template })
    expect(saveButton().disabled).toBe(true)
    await shortcut("s")
    expect(templateApi.importTemplateJson).not.toHaveBeenCalled()

    await typeIn(card("f1").querySelector("[data-card-name]"), "Cambiado")
    expect(saveButton().disabled).toBe(false)
    const sent = payload()
    await shortcut("s")
    expect(templateApi.importTemplateJson).toHaveBeenCalledTimes(1)
    expect(vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1]).toEqual(sent)
  })

  it("si el servidor no guarda, muestra su mensaje y sigue en edición con los cambios", async () => {
    vi.mocked(templateApi.importTemplateJson).mockRejectedValue(new ApiError("Hay un proceso abierto: páuselo antes de guardar", 409))
    await mountForm({ template })
    await typeIn(card("f1").querySelector("[data-card-name]"), "Cambiado")
    await pick(saveButton())

    expect(body().querySelector('[role="alert"]')!.textContent).toContain("Hay un proceso abierto: páuselo antes de guardar")
    expect(status()).toBe("Cambios sin guardar")
    const name = card("f1").querySelector<HTMLInputElement>("[data-card-name]")!
    expect(name.value).toBe("Cambiado")
    expect(name.disabled).toBe(false)
  })

  it("el constructor ya no muestra el título del documento y al guardar conserva el título guardado", async () => {
    const { payload } = await mountForm({ template })
    expect(body().querySelector('[aria-label="Título del documento"]')).toBeNull()
    expect(payload().title).toBe(template.titleBlock.text)
    await typeIn(sectionCard("s1").querySelector("[data-section-title]"), "Uno bis")
    await pick(saveButton())
    expect(vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1]).toMatchObject({ title: template.titleBlock.text })
  })

  it("una sección se renombra en un paso y se elimina desde «Más», sin «Duplicar» ni «Hoja horizontal», con «Deshacer»", async () => {
    const { payload } = await mountForm({ template })
    const base = payload()
    const title = (): HTMLInputElement => sectionCard("s1").querySelector<HTMLInputElement>("[data-section-title]")!

    await typeIn(title(), "Uno b")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    await typeIn(title(), "Uno bis")
    expect(payload().sections[0]!.title).toBe("Uno bis")
    await undoShortcut()
    expect(title().value).toBe("Uno")
    expect(JSON.stringify(payload())).toBe(JSON.stringify(base))

    expect(sectionCard("s1").querySelector('[role="switch"]')).toBeNull()
    await openMenu(sectionCard("s1").querySelector('button[aria-label="Más opciones de la sección"]'))
    expect([...body().querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')].map((item) => item.textContent?.trim())).toEqual(["Eliminar la sección"])
    expect(payload().sections[0]!.orientation).toBe(base.sections[0]!.orientation)
    fireEvent.keyDown(document.activeElement ?? body(), { key: "Escape" })
    await settle()
    expect(JSON.stringify(payload().sections[0]!.fields)).toBe(JSON.stringify(base.sections[0]!.fields))

    expect(sectionCard("s1").querySelector('button[aria-label="Duplicar la sección"]')).toBeNull()
    expect(sectionCard("s1").querySelector('button[aria-label="Eliminar la sección"]')).toBeNull()
    const before = payload()
    await openMenu(sectionCard("s2").querySelector('button[aria-label="Más opciones de la sección"]'))
    expect([...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) => item.textContent?.trim())).toEqual(["Eliminar la sección"])
    await pick([...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.trim() === "Eliminar la sección")!)
    expect(removeDialog()!.textContent).toContain("¿Eliminar la sección «Dos»?")
    expect(payload().sections.map((item) => item.key)).toContain("dos")
    await confirmRemove()
    expect(payload().sections.map((item) => item.key)).not.toContain("dos")
    const [message, options] = vi.mocked(toast.success).mock.calls.at(-1)!
    expect(message).toBe("Sección eliminada")
    act(() => (options as { action: { label: string; onClick: () => void } }).action.onClick())
    await settle()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(before))
  })

  it("Ctrl+Z, Ctrl+Mayús+Z y Ctrl+Y deshacen y rehacen, y al volver a lo guardado no quedan cambios", async () => {
    const { payload } = await mountForm({ template })
    const base = payload()
    await chooseInCardMenu("f1", "Duplicar")
    expect(fieldKeys(payload(), 0)).toHaveLength(3)
    expect(status()).toBe("Cambios sin guardar")

    await shortcut("z")
    expect(JSON.stringify(payload())).toBe(JSON.stringify(base))
    expect(status()).toBe("Guardado")
    expect(saveButton().disabled).toBe(true)

    await shortcut("z", true)
    expect(fieldKeys(payload(), 0)).toHaveLength(3)
    await shortcut("z")
    await shortcut("y")
    expect(fieldKeys(payload(), 0)).toHaveLength(3)
  })

  it("al editar ocupa la pantalla completa y la suelta al salir", async () => {
    const { unmount } = await mountForm({ template })
    expect(templateEditorState.open.value).toBe(true)
    unmount()
    expect(templateEditorState.open.value).toBe(false)
  })
})
