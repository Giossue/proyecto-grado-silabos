import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, nothingToUndo, settle, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { addInSection, card, cardButton, mountForm, officialTemplate, openMenu, pick, sectionAdd, sectionCard } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>

const untouched = (template: Template): TemplateDraftPayload =>
  draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), tables: NO_TABLES, variables: null, presets: null }, template.titleBlock.text)
const keysOf = (payload: TemplateDraftPayload, section: string): string[] => payload.sections.find((item) => item.key === section)!.fields.map((field) => field.key)
const fieldOf = (payload: TemplateDraftPayload, key: string) => payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)
const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const toggleOf = (id: string): HTMLButtonElement => sectionCard(id).querySelector<HTMLButtonElement>("[data-section-toggle]")!
const isOpen = (id: string): boolean => toggleOf(id).getAttribute("aria-expanded") === "true"
const sectionIds = (): string[] => [...body().querySelectorAll<HTMLElement>("[data-section-card]")].map((element) => element.getAttribute("data-section-card")!)
const withEmptyFirst = (): Template => {
  const template = officialTemplate()
  return { ...template, sections: [{ id: "s-vacia", key: "vacia", title: "Vacía", orientation: "portrait", fields: [] }, ...template.sections] }
}
const undoToStart = async (template: Template, payload: () => TemplateDraftPayload): Promise<void> => {
  await undoShortcut()
  expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
  expect(await nothingToUndo(payload)).toBe(true)
}

describe("TemplateFormBuilder: «Agregar» al final de cada sección abierta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("ya no hay barra flotante para agregar, ni al elegir una tarjeta ni al elegir una sección", async () => {
    await mountForm({ template: officialTemplate() })

    await pick(card("f-nombre_campus"))
    expect(body().querySelector('[role="toolbar"][aria-label="Agregar a la plantilla"]')).toBeNull()
    expect(body().querySelector("[data-form-toolbar]")).toBeNull()
    await pick(sectionCard("s-identificacion"))
    expect(body().querySelector('[role="toolbar"][aria-label="Agregar a la plantilla"]')).toBeNull()
    expect(body().querySelector("[data-form-toolbar]")).toBeNull()
  })

  it("cada sección abierta, también una vacía, muestra «Agregar» bajo su última tarjeta; las plegadas no", async () => {
    await mountForm({ template: withEmptyFirst() })

    expect(isOpen("s-vacia")).toBe(true)
    expect(sectionAdd("s-vacia")).not.toBeNull()
    expect(sectionAdd("s-vacia")!.closest("[hidden]")).toBeNull()
    expect(sectionAdd("s-vacia")!.textContent?.trim()).toBe("Agregar")
    expect(sectionAdd("s-vacia")!.getAttribute("aria-label")).toBe("Agregar a la sección «Vacía»")
    expect(sectionAdd("s-vacia")!.disabled).toBe(false)
    expect(sectionAdd("s-identificacion")!.closest("[hidden]")).not.toBeNull()

    await pick(toggleOf("s-identificacion"))
    const button = sectionAdd("s-identificacion")!
    expect(button.closest("[hidden]")).toBeNull()
    const cards = [...body().querySelectorAll<HTMLElement>('[data-form-section="s-identificacion"] [data-field-card]')]
    expect(cards.at(-1)!.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect([...body().querySelectorAll("[data-section-add]")].filter((element) => !element.closest("[hidden]"))).toHaveLength(2)

    await pick(toggleOf("s-vacia"))
    expect(sectionAdd("s-vacia")!.closest("[hidden]")).not.toBeNull()
  })

  it("el menú tiene «Agregar pregunta», «Agregar texto fijo» y «Agregar sección»", async () => {
    await mountForm({ template: officialTemplate() })

    await openMenu(sectionAdd("s-identificacion"))
    expect([...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) => item.textContent?.trim())).toEqual(["Agregar pregunta", "Agregar texto fijo", "Agregar sección"])
  })

  it("«Agregar pregunta» la deja al final de esa sección, aunque haya otra tarjeta elegida, y se deshace de una vez", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    await pick(toggleOf("s-metodologia"))
    await pick(card("f-tecnicas_ensenanza"))

    await addInSection("s-metodologia", "Agregar pregunta")
    const keys = keysOf(payload(), "metodologia")
    expect(keys.slice(0, 5)).toEqual(["metodologia", "tecnicas_ensenanza", "recursos_medios", "herramientas_tic", "ambientes_aprendizaje"])
    expect(keys).toHaveLength(6)
    expect(fieldOf(payload(), keys[5]!)!.quien_llena).toBe("carrera")
    const created = [...body().querySelectorAll<HTMLElement>('[data-form-section="s-metodologia"] [data-field-card]')].at(-1)!
    expect(created.getAttribute("data-selected")).toBe("true")
    expect(created.querySelector("[data-card-type]")!.textContent!.trim()).toBe("Párrafo")
    expect(document.activeElement).toBe(created.querySelector("[data-card-name]"))

    await undoToStart(template, payload)
  })

  it("«Agregar texto fijo» lo deja al final de esa sección y se deshace de una vez", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })

    await addInSection("s-identificacion", "Agregar texto fijo")
    const keys = keysOf(payload(), "identificacion")
    expect(keys.slice(0, 4)).toEqual(["asignatura", "nombre_campus", "correquisitos_asignatura", "formacion_docente"])
    expect(fieldOf(payload(), keys[4]!)!.quien_llena).toBe("institucional")
    const created = [...body().querySelectorAll<HTMLElement>('[data-form-section="s-identificacion"] [data-field-card]')].at(-1)!
    expect(created.getAttribute("data-card-kind")).toBe("texto-fijo")
    expect(created.getAttribute("data-selected")).toBe("true")

    await undoToStart(template, payload)
  })

  it("«Agregar pregunta» en una sección vacía la deja dentro y a la vista", async () => {
    const template = withEmptyFirst()
    const { payload } = await mountForm({ template })

    await addInSection("s-vacia", "Agregar pregunta")
    expect(keysOf(payload(), "vacia")).toHaveLength(1)
    const created = body().querySelector<HTMLElement>('[data-form-section="s-vacia"] [data-field-card]')!
    expect(created.closest("[hidden]")).toBeNull()
    expect(isOpen("s-vacia")).toBe(true)

    await undoToStart(template, payload)
  })

  it("la sección elegida muestra a su derecha «Agregar sección», que crea una justo debajo en un paso", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    const aside = (id: string): HTMLButtonElement | null => sectionCard(id).querySelector<HTMLButtonElement>("[data-section-aside] button")

    expect(aside("s-identificacion")?.textContent?.trim()).toBe("Agregar sección")
    expect(aside("s-descripcion")).toBeNull()
    await pick(sectionCard("s-descripcion").querySelector<HTMLElement>("[data-section-title]")!)
    expect(aside("s-identificacion")).toBeNull()

    await pick(aside("s-descripcion")!)
    const keys = payload().sections.map((section) => section.key)
    expect(payload().sections[keys.indexOf("descripcion") + 1]!.title).toBe("Nueva sección")
    const created = sectionIds()[sectionIds().indexOf("s-descripcion") + 1]!
    expect(document.activeElement).toBe(sectionCard(created).querySelector("[data-section-title]"))
    await undoToStart(template, payload)
  })

  it("«Agregar sección» crea una sección justo después de esa, abierta y con su título enfocado, y se deshace de una vez", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    await pick(toggleOf("s-evaluacion"))
    await pick(card("f-nombre_campus"))

    await addInSection("s-evaluacion", "Agregar sección")
    const keys = payload().sections.map((section) => section.key)
    expect(payload().sections[keys.indexOf("evaluacion") + 1]!.title).toBe("Nueva sección")
    expect(payload().sections[keys.indexOf("evaluacion") + 2]!.key).toBe("perfil_egreso")
    const created = sectionIds()[sectionIds().indexOf("s-evaluacion") + 1]!
    expect(created.startsWith("s-")).toBe(false)
    expect(isOpen(created)).toBe(true)
    expect(sectionCard(created).getAttribute("data-selected")).toBe("true")
    expect(document.activeElement).toBe(sectionCard(created).querySelector("[data-section-title]"))
    expect(sectionAdd(created)).not.toBeNull()

    await undoToStart(template, payload)
  })

  it("abrir y cerrar el menú sin elegir nada deja la plantilla idéntica byte a byte", async () => {
    const template = officialTemplate()
    const { payload, onDirty } = await mountForm({ template })

    await openMenu(sectionAdd("s-identificacion"))
    fireEvent.keyDown(body().querySelector('[role="menu"]')!, { key: "Escape" })
    await settle()

    expect(body().querySelector('[role="menu"]')).toBeNull()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
    expect(await nothingToUndo(payload)).toBe(true)
    expect(body().querySelector("[data-save-status]")!.textContent).toBe("Guardado")
    expect(onDirty).not.toHaveBeenCalledWith(true)
  })

  it("con un proceso de sílabos abierto «Agregar» está desactivado", async () => {
    await mountForm({ template: officialTemplate(), processLock: "Pause el proceso de sílabos para editar la plantilla" })

    expect(sectionAdd("s-identificacion")!.disabled).toBe(true)
  })
})
