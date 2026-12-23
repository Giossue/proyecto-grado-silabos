import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, nothingToUndo, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { draftPayload } from "@/components/domain/configuration/templateDraftState"
import { addQuestion, addSectionAfter, card, mountForm, officialTemplate, pick, sectionAdd, sectionCard } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>

const untouched = (template: Template): TemplateDraftPayload =>
  draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), variables: null, presets: null }, template.titleBlock.text)
const keysOf = (payload: TemplateDraftPayload, section: string): string[] => payload.sections.find((item) => item.key === section)!.fields.map((field) => field.key)
const fieldOf = (payload: TemplateDraftPayload, key: string) => payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)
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

  it("toda sección abierta termina con «Agregar», tenga o no preguntas", async () => {
    await mountForm({ template: withEmptyFirst() })

    expect(isOpen("s-vacia")).toBe(false)
    await pick(toggleOf("s-vacia"))
    expect(sectionAdd("s-vacia")).not.toBeNull()
    expect(sectionAdd("s-vacia")!.closest("[hidden]")).toBeNull()
    expect(sectionAdd("s-vacia")!.textContent?.trim()).toBe("Agregar")
    expect(sectionAdd("s-vacia")!.getAttribute("aria-label")).toBe("Agregar una pregunta a «Vacía»")
    expect(sectionAdd("s-vacia")!.disabled).toBe(false)
    expect(sectionAdd("s-descripcion")!.closest("[hidden]")).not.toBeNull()

    await pick(toggleOf("s-vacia"))
    expect(sectionAdd("s-vacia")!.closest("[hidden]")).not.toBeNull()
  })

  it("«Agregar» deja una pregunta al final de una sección que ya tiene, sin tener que elegir una antes", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await pick(toggleOf("s-metodologia"))
    const before = payload().sections.find((section) => section.key === "metodologia")!.fields.map((field) => field.key)
    await pick(sectionAdd("s-metodologia")!)

    const after = payload().sections.find((section) => section.key === "metodologia")!.fields.map((field) => field.key)
    expect(after.slice(0, -1)).toEqual(before)
    expect(after).toHaveLength(before.length + 1)
  })

  it("la barra de la última pregunta deja una pregunta al final de esa sección y se deshace de una vez", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    await pick(toggleOf("s-metodologia"))
    await pick(card("f-ambientes_aprendizaje"))

    await pick(body().querySelector<HTMLElement>("[data-card-bar-question]")!)
    const keys = keysOf(payload(), "metodologia")
    expect(keys.slice(0, 5)).toEqual(["metodologia", "tecnicas_ensenanza", "recursos_medios", "herramientas_tic", "ambientes_aprendizaje"])
    expect(keys).toHaveLength(6)
    expect(fieldOf(payload(), keys[5]!)!.quien_llena).toBe("carrera")
    const created = [...body().querySelectorAll<HTMLElement>('[data-form-section="s-metodologia"] [data-field-card]')].at(-1)!
    expect(created.getAttribute("data-selected")).toBe("true")
    expect(created.querySelector("[data-card-type]")!.textContent!.trim()).toBe("Párrafo")

    await undoToStart(template, payload)
  })

  it("«Agregar» en una sección vacía deja la pregunta dentro y a la vista", async () => {
    const template = withEmptyFirst()
    const { payload } = await mountForm({ template })

    await addQuestion("s-vacia")
    expect(keysOf(payload(), "vacia")).toHaveLength(1)
    const created = body().querySelector<HTMLElement>('[data-form-section="s-vacia"] [data-field-card]')!
    expect(created.closest("[hidden]")).toBeNull()
    expect(isOpen("s-vacia")).toBe(true)

    await undoToStart(template, payload)
  })

  it("la sección elegida muestra a su derecha el icono «Agregar sección», que crea una justo debajo en un paso", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    const aside = (id: string): HTMLButtonElement | null => sectionCard(id).querySelector<HTMLButtonElement>("[data-section-aside] button")

    expect(aside("s-identificacion")?.getAttribute("aria-label")).toBe("Agregar sección después de esta")
    expect(aside("s-identificacion")?.textContent?.trim()).toBe("")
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

    await addSectionAfter("s-evaluacion")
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

  it("con un proceso de sílabos abierto «Agregar» está desactivado", async () => {
    await mountForm({ template: withEmptyFirst(), processLock: "Pause el proceso de sílabos para editar la plantilla" })

    expect(sectionAdd("s-vacia")!.disabled).toBe(true)
  })
})
