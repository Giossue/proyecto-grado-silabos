import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, cardButton, mountForm, openMenu, pick, sectionCard, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import { toast } from "@/lib/toast"
import { templateEditorState } from "@/state/templateEditor"
import { emptyDocument } from "@/types/configuration"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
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

const listBlock = (label: string, list: string, item: string): BlockDefinition => ({
  label,
  props: {},
  value: { [list]: { type: "array", title: item, minItems: 1, maxItems: 8, initial: 1, items: { type: "string", maxLength: 1000, multiline: true } } },
  rules: [],
  layout: [{ type: "group", attrs: { repeat: { value: list, as: item } }, content: [{ type: "bulletList", attrs: { when: { item, empty: false } }, content: [{ type: "listItem", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "slot", attrs: { item } }] }] }] }] }],
})

const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const status = (): string => body().querySelector("[data-save-status]")!.textContent!.trim()
const saveButton = (): HTMLButtonElement => buttonIn(topBar(), "Guardar")!
const shortcut = async (key: string, shiftKey = false): Promise<void> => {
  fireEvent.keyDown(body(), { key, ctrlKey: true, shiftKey })
  await settle()
}
const fieldKeys = (payload: TemplateDraftPayload, index: number): string[] => payload.sections[index]!.fields.map((item) => item.key)
const labelItem = (): HTMLElement => {
  const item = [...body().querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')].find((entry) => entry.textContent?.trim() === "Mostrar el nombre en el documento")
  expect(item).toBeTruthy()
  return item!
}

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

  it("el título del documento se cambia en la barra y viaja al guardar", async () => {
    const { payload } = await mountForm({ template })
    const before = payload()
    await typeIn(body().querySelector('[aria-label="Título del documento"]'), "SÍLABO UEB")
    expect(JSON.stringify(payload())).toBe(JSON.stringify({ ...before, title: "SÍLABO UEB" }))
    await pick(saveButton())
    expect(vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1]).toMatchObject({ title: "SÍLABO UEB" })
  })

  it("el título del documento va debajo de la barra, centrado encima de las secciones, y no en la barra", async () => {
    await mountForm({ template })
    const input = body().querySelector<HTMLInputElement>('[aria-label="Título del documento"]')!
    expect(topBar().contains(input)).toBe(false)
    const cards = body().querySelector<HTMLElement>('[data-tour="template-cards"]')!
    expect(cards.firstElementChild!.contains(input)).toBe(true)
    expect(cards.className).toContain("max-w-5xl")
    expect(input.className).toContain("max-w-xl")
    expect(input.className).toContain("text-center")
    expect(input.compareDocumentPosition(body().querySelector("[data-section-card]")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("una sección se renombra en un paso, pasa a «Hoja horizontal» y se elimina desde «Más», sin «Duplicar», con «Deshacer»", async () => {
    const { payload } = await mountForm({ template })
    const base = payload()
    const title = (): HTMLInputElement => sectionCard("s1").querySelector<HTMLInputElement>("[data-section-title]")!

    await typeIn(title(), "Uno b")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    await typeIn(title(), "Uno bis")
    expect(payload().sections[0]!.title).toBe("Uno bis")
    await pick(cardButton(topBar(), "Deshacer")!)
    expect(title().value).toBe("Uno")
    expect(JSON.stringify(payload())).toBe(JSON.stringify(base))

    expect(sectionCard("s1").querySelector('[role="switch"]')).toBeNull()
    await openMenu(sectionCard("s1").querySelector('button[aria-label="Más opciones de la sección"]'))
    const landscape = [...body().querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')].find((item) => item.textContent?.trim() === "Hoja horizontal")!
    expect(landscape.getAttribute("aria-checked")).toBe("false")
    await pick(landscape)
    expect(payload().sections[0]!.orientation).toBe("landscape")
    await openMenu(sectionCard("s1").querySelector('button[aria-label="Más opciones de la sección"]'))
    expect([...body().querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')].find((item) => item.textContent?.trim() === "Hoja horizontal")!.getAttribute("aria-checked")).toBe("true")
    fireEvent.keyDown(document.activeElement ?? body(), { key: "Escape" })
    await settle()
    expect(JSON.stringify(payload().sections[0]!.fields)).toBe(JSON.stringify(base.sections[0]!.fields))

    expect(sectionCard("s1").querySelector('button[aria-label="Duplicar la sección"]')).toBeNull()
    expect(sectionCard("s1").querySelector('button[aria-label="Eliminar la sección"]')).toBeNull()
    const before = payload()
    await openMenu(sectionCard("s2").querySelector('button[aria-label="Más opciones de la sección"]'))
    expect([...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) => item.textContent?.trim())).toEqual(["Subir la sección", "Bajar la sección", "Eliminar la sección"])
    await pick([...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.trim() === "Eliminar la sección")!)
    expect(payload().sections.map((item) => item.key)).not.toContain("dos")
    const [message, options] = vi.mocked(toast.success).mock.calls.at(-1)!
    expect(message).toBe("Sección eliminada")
    act(() => (options as { action: { label: string; onClick: () => void } }).action.onClick())
    await settle()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(before))
  })

  it("las acciones de la tarjeta son solo iconos con su nombre, y «Obligatoria» tiene el mismo tamaño de letra que los botones", async () => {
    await mountForm({ template })
    const footer = card("f1").querySelector<HTMLElement>("[data-card-actions]")!
    for (const label of ["Duplicar", "Eliminar", "Más"]) {
      const button = cardButton(footer, label)
      expect(button, label).toBeTruthy()
      expect(button!.textContent!.trim(), label).toBe("")
    }
    const required = [...footer.querySelectorAll("label")].find((item) => item.textContent?.trim() === "Obligatoria")!
    expect(required.className).toContain("text-sm")
  })

  it("«Mostrar el nombre en el documento» de «Más» lo deja fuera del documento y lo vuelve a poner", async () => {
    const hidden: Template = { ...template, sections: [{ ...template.sections[0]!, fields: [{ ...field("f1", "Primero"), label_in_document: false }, field("f2", "Segundo")] }, template.sections[1]!] }
    const { payload } = await mountForm({ template: hidden })
    expect(payload().sections[0]!.fields.map((item) => item.label_in_document)).toEqual([false, undefined])
    expect(status()).toBe("Guardado")

    await openMenu(card("f2").querySelector("[data-card-more]"))
    expect(labelItem().getAttribute("aria-checked")).toBe("true")
    await pick(labelItem())
    expect(payload().sections[0]!.fields[1]!.label_in_document).toBe(false)

    await openMenu(card("f1").querySelector("[data-card-more]"))
    expect(labelItem().getAttribute("aria-checked")).toBe("false")
    await pick(labelItem())
    expect(payload().sections[0]!.fields[0]).not.toHaveProperty("label_in_document")
  })

  it("Ctrl+Z, Ctrl+Mayús+Z y Ctrl+Y deshacen y rehacen, y al volver a lo guardado no quedan cambios", async () => {
    const { payload } = await mountForm({ template })
    const base = payload()
    await pick(cardButton(card("f1"), "Duplicar")!)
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

  it("«Vista previa» muestra las listas sin filas de ejemplo", async () => {
    const base = definition as unknown as TemplateDefinitionPayload
    setTemplateRuntime({ ...base, blocks: { ...base.blocks, objetivos_especificos: listBlock("Objetivos específicos", "objetivos", "objetivo") } }, {})
    const lists: Template = {
      ...template,
      sections: [{ id: "s1", key: "objetivos", title: "3. Objetivos", orientation: "portrait", fields: [{ ...field("f-obj", "Objetivos específicos"), key: "objetivos_especificos", content: { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "objetivos_especificos", props: {}, value: { objetivos: [""] } } }] } }] }],
    }
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: lists.sections, sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    await mountForm({ template: lists })

    await pick(buttonIn(topBar(), "Vista previa")!)
    const sheet = body().querySelector("[data-sheet]")!
    expect(sheet.textContent).toContain("Objetivos específicos")
    expect(sheet.textContent).not.toContain("Objetivo 1")
  })
})
