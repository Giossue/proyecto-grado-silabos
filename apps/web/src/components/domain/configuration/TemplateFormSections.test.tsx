import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { buttonIn, card, mountForm, officialTemplate, openMenu, pick, sectionCard, typeIn } from "@/components/domain/configuration/templateFormTesting"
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
const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const toolbar = (): HTMLElement => body().querySelector<HTMLElement>('[role="toolbar"][aria-label="Agregar a la plantilla"]')!
const toggleOf = (id: string): HTMLButtonElement => sectionCard(id).querySelector<HTMLButtonElement>("[data-section-toggle]")!
const isOpen = (id: string): boolean => toggleOf(id).getAttribute("aria-expanded") === "true"
const openSections = (): string[] => [...body().querySelectorAll<HTMLElement>("[data-section-card]")].map((element) => element.getAttribute("data-section-card")!).filter(isOpen)
const summary = (id: string): string => sectionCard(id).querySelector("[data-section-summary]")?.textContent?.trim() ?? ""
const menuItem = (text: string): HTMLElement | undefined => [...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.trim() === text)

describe("TemplateFormBuilder: secciones plegables", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("al entrar solo la primera sección está abierta; «Plegar» y «Desplegar» la cierran y la abren", async () => {
    await mountForm({ template: officialTemplate() })

    expect(openSections()).toEqual(["s-identificacion"])
    const content = (id: string): HTMLElement => document.getElementById(toggleOf(id).getAttribute("aria-controls")!)!
    expect(content("s-descripcion").hidden).toBe(true)
    expect(content("s-descripcion").contains(card("f-descripcion"))).toBe(true)
    expect(toggleOf("s-descripcion").textContent?.trim()).toBe("Desplegar")

    await pick(toggleOf("s-descripcion"))
    expect(isOpen("s-descripcion")).toBe(true)
    expect(content("s-descripcion").hidden).toBe(false)
    expect(toggleOf("s-descripcion").textContent?.trim()).toBe("Plegar")
    expect(openSections()).toEqual(["s-identificacion", "s-descripcion"])

    await pick(toggleOf("s-identificacion"))
    expect(openSections()).toEqual(["s-descripcion"])
    expect(content("s-identificacion").hidden).toBe(true)
  })

  it("plegada muestra cuántas preguntas, textos fijos y problemas tiene", async () => {
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [{ path: "sections.1.fields.0.content", message: "Falta el texto.", blocking: true }, { path: "sections.1.fields.0.label", message: "Falta el nombre.", blocking: true }] })
    await mountForm({ template: officialTemplate() })

    expect(summary("s-metodologia")).toBe("5 preguntas")
    expect(summary("s-bibliografia")).toBe("2 preguntas · 1 texto fijo")
    expect(summary("s-descripcion")).toBe("1 pregunta")
    expect(summary("s-identificacion")).toBe("")

    await typeIn(card("f-objetivo_general").querySelector("[data-card-name]"), "Objetivo")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    await settle()
    expect(summary("s-descripcion")).toBe("1 pregunta · 2 problemas")
  })

  it("«Plegar» y «Desplegar» no cambian lo guardado ni dejan pasos de deshacer", async () => {
    const template = officialTemplate()
    const { payload, onDirty } = await mountForm({ template })

    await pick(toggleOf("s-objetivos"))
    await pick(toggleOf("s-identificacion"))
    await pick(toggleOf("s-objetivos"))
    await pick(toggleOf("s-bibliografia"))

    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
    expect(buttonIn(topBar(), "Deshacer")!.disabled).toBe(true)
    expect(body().querySelector("[data-save-status]")!.textContent).toBe("Guardado")
    expect(onDirty).not.toHaveBeenCalledWith(true)
  })

  it("una sección se abre sola al agregar una tarjeta dentro", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })

    await pick(sectionCard("s-evaluacion"))
    expect(isOpen("s-evaluacion")).toBe(false)
    await pick(buttonIn(toolbar(), "Agregar pregunta")!)
    expect(keysOf(payload(), "evaluacion")).toHaveLength(3)
    expect(isOpen("s-evaluacion")).toBe(true)

    await pick(buttonIn(toolbar(), "Agregar sección")!)
    const ids = [...body().querySelectorAll<HTMLElement>("[data-section-card]")].map((element) => element.getAttribute("data-section-card")!)
    const created = ids[ids.indexOf("s-evaluacion") + 1]!
    expect(created.startsWith("s-")).toBe(false)
    expect(isOpen(created)).toBe(true)
  })

  it("una sección se abre sola al mover una tarjeta a ella con «Mover a otra sección»", async () => {
    await mountForm({ template: officialTemplate() })

    await openMenu(card("f-nombre_campus").querySelector("[data-card-more]"))
    fireEvent.keyDown(menuItem("Mover a otra sección")!, { key: "ArrowRight" })
    await settle()
    fireEvent.click(menuItem("5. Habilidades blandas de la asignatura")!)
    await settle()

    expect(isOpen("s-habilidades")).toBe(true)
    expect(body().querySelector('[data-form-section="s-habilidades"]')!.contains(card("f-nombre_campus"))).toBe(true)
  })

  it("una sección se abre sola al ir a un problema que está dentro", async () => {
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [{ path: "sections.6.fields.2.content", message: "Falta el texto.", blocking: true }] })
    await mountForm({ template: officialTemplate() })
    await typeIn(card("f-objetivo_general").querySelector("[data-card-name]"), "Objetivo")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    await settle()
    expect(isOpen("s-metodologia")).toBe(false)

    await pick(topBar().querySelector<HTMLElement>("[data-problems]")!)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(isOpen("s-metodologia")).toBe(true)
    expect(card("f-recursos_medios").getAttribute("data-selected")).toBe("true")
  })

  it("una sección se abre sola al deshacer algo que está dentro", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await pick(toggleOf("s-descripcion"))
    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Resumen")
    await pick(toggleOf("s-descripcion"))
    expect(isOpen("s-descripcion")).toBe(false)

    await pick(buttonIn(topBar(), "Deshacer")!)
    expect(payload().sections[1]!.fields[0]!.label).toBe("Descripción")
    expect(isOpen("s-descripcion")).toBe(true)
    expect(openSections()).toEqual(["s-identificacion", "s-descripcion"])
  })
})
