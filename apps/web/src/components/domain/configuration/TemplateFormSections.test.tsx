import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, nothingToUndo, settle, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { addInSection, buttonIn, card, cardButton, mountForm, officialTemplate, openMenu, pick, sectionCard, typeIn } from "@/components/domain/configuration/templateFormTesting"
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
const toggleOf = (id: string): HTMLButtonElement => sectionCard(id).querySelector<HTMLButtonElement>("[data-section-toggle]")!
const isOpen = (id: string): boolean => toggleOf(id).getAttribute("aria-expanded") === "true"
const openSections = (): string[] => [...body().querySelectorAll<HTMLElement>("[data-section-card]")].map((element) => element.getAttribute("data-section-card")!).filter(isOpen)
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

  it("al entrar solo la primera sección está abierta; «Contraer» y «Desplegar» la cierran y la abren", async () => {
    await mountForm({ template: officialTemplate() })

    expect(openSections()).toEqual(["s-identificacion"])
    const content = (id: string): HTMLElement => document.getElementById(toggleOf(id).getAttribute("aria-controls")!)!
    expect(content("s-descripcion").hidden).toBe(true)
    expect(content("s-descripcion").contains(card("f-descripcion"))).toBe(true)
    expect(toggleOf("s-descripcion").textContent?.trim()).toBe("")
    expect(toggleOf("s-descripcion").getAttribute("aria-label")).toBe("Desplegar")
    expect(toggleOf("s-descripcion").querySelector("svg")!.getAttribute("class")).not.toContain("rotate-180")
    expect(toggleOf("s-descripcion").nextElementSibling?.hasAttribute("data-section-more")).toBe(true)

    await pick(toggleOf("s-descripcion"))
    expect(isOpen("s-descripcion")).toBe(true)
    expect(content("s-descripcion").hidden).toBe(false)
    expect(toggleOf("s-descripcion").textContent?.trim()).toBe("")
    expect(toggleOf("s-descripcion").getAttribute("aria-label")).toBe("Contraer")
    expect(toggleOf("s-descripcion").querySelector("svg")!.getAttribute("class")).toContain("rotate-180")
    expect(openSections()).toEqual(["s-identificacion", "s-descripcion"])

    await pick(toggleOf("s-identificacion"))
    expect(openSections()).toEqual(["s-descripcion"])
    expect(content("s-identificacion").hidden).toBe(true)
  })

  it("al plegar y desplegar, la sección se desliza con todo su contenido; al entrar aparece ya abierta, sin deslizarse", async () => {
    await mountForm({ template: officialTemplate() })
    const content = (id: string): HTMLElement => document.getElementById(toggleOf(id).getAttribute("aria-controls")!)!
    const adder = (id: string): HTMLElement | null => body().querySelector<HTMLElement>(`[data-form-section="${id}"] [data-section-add]`)

    expect(content("s-identificacion").getAttribute("data-fold")).toBe("still")
    expect(content("s-descripcion").getAttribute("data-fold")).toBe("sliding")
    expect(adder("s-descripcion")!.closest("[hidden]")).toBe(content("s-descripcion"))

    await pick(toggleOf("s-identificacion"))
    expect(content("s-identificacion").getAttribute("data-fold")).toBe("sliding")
    expect(adder("s-identificacion")!.closest("[hidden]")).toBe(content("s-identificacion"))

    await pick(toggleOf("s-identificacion"))
    expect(content("s-identificacion").getAttribute("data-fold")).toBe("sliding")
    expect(adder("s-identificacion")!.closest("[hidden]")).toBeNull()
  })

  it("una pregunta se pliega y se despliega sin perder lo que tiene dentro", async () => {
    await mountForm({ template: officialTemplate() })
    await pick(toggleOf("s-descripcion"))
    const toggle = (): HTMLButtonElement => card("f-descripcion").querySelector<HTMLButtonElement>("[data-card-toggle]")!
    const content = (): HTMLElement => document.getElementById(toggle().getAttribute("aria-controls")!)!

    expect(toggle().getAttribute("aria-expanded")).toBe("true")
    expect(content().hidden).toBe(false)
    expect(content().getAttribute("data-fold")).toBe("still")

    await pick(toggle())
    expect(toggle().getAttribute("aria-expanded")).toBe("false")
    expect(content().hidden).toBe(true)
    expect(content().getAttribute("data-fold")).toBe("sliding")

    await pick(toggle())
    expect(content().hidden).toBe(false)
  })

  it("las tarjetas de una sección abierta cuelgan de ella: con sangría y una raya a la izquierda, en color solo en la sección actual", async () => {
    await mountForm({ template: officialTemplate() })
    await pick(toggleOf("s-descripcion"))
    await pick(sectionCard("s-identificacion"))
    const bodyOf = (id: string): HTMLElement => document.getElementById(toggleOf(id).getAttribute("aria-controls")!)!
    const classes = (element: Element): string[] => element.getAttribute("class")!.split(/\s+/)

    for (const id of ["s-identificacion", "s-descripcion"]) {
      expect(bodyOf(id).hasAttribute("data-section-body")).toBe(true)
      expect(classes(bodyOf(id))).toEqual(expect.arrayContaining(["ml-4", "border-l-2", "pl-4"]))
      expect(bodyOf(id).contains(body().querySelector(`[data-form-section="${id}"] [data-section-add]`))).toBe(true)
    }
    expect(classes(bodyOf("s-identificacion"))).toContain("border-primary/40")
    expect(classes(bodyOf("s-descripcion"))).not.toContain("border-primary/40")
    expect(classes(bodyOf("s-descripcion"))).toContain("border-border")

    await pick(sectionCard("s-descripcion"))
    expect(classes(bodyOf("s-descripcion"))).toContain("border-primary/40")
    expect(classes(bodyOf("s-identificacion"))).not.toContain("border-primary/40")

    const wrapper = body().querySelector<HTMLElement>('[data-form-section="s-descripcion"]')!
    const gap = (element: Element): number => Number(classes(element).find((name) => /^gap-\d+$/.test(name))!.slice(4))
    expect(gap(wrapper)).toBeLessThan(gap(bodyOf("s-descripcion")))
    expect(gap(bodyOf("s-descripcion"))).toBeLessThan(gap(wrapper.parentElement!))
  })

  it("solo la sección donde está el usuario lleva el color: su número y su borde de arriba", async () => {
    await mountForm({ template: officialTemplate() })
    const marked = (): string[] => [...body().querySelectorAll<HTMLElement>("[data-section-card][data-current]")].map((element) => element.getAttribute("data-section-card")!)
    const tab = (id: string): HTMLElement => sectionCard(id).querySelector<HTMLElement>("[data-section-tab]")!
    const frame = (id: string): HTMLElement => sectionCard(id).querySelector<HTMLElement>("section")!

    expect(marked()).toEqual(["s-identificacion"])
    expect(tab("s-identificacion").className).toContain("bg-primary")
    expect(tab("s-descripcion").className).not.toContain("bg-primary")
    expect(frame("s-descripcion").className).not.toMatch(/border-(t|l)-primary/)

    await pick(toggleOf("s-descripcion"))
    await pick(card("f-descripcion"))
    expect(marked()).toEqual(["s-descripcion"])
    expect(tab("s-descripcion").className).toContain("bg-primary")
    expect(frame("s-descripcion").className).not.toContain("border-t-primary")
    expect(frame("s-descripcion").className).not.toContain("border-l-primary")
    expect(tab("s-identificacion").className).not.toContain("bg-primary")
    expect(frame("s-identificacion").className).not.toMatch(/border-(t|l)-primary/)
  })

  it("plegada no muestra cuentas debajo del título; si tiene problemas dentro, se marca en rojo", async () => {
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [{ path: "sections.1.fields.0.content", message: "Falta el texto.", blocking: true }] })
    await mountForm({ template: officialTemplate() })
    await typeIn(card("f-objetivo_general").querySelector("[data-card-name]"), "Objetivo")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    await settle()

    expect(body().querySelector("[data-section-summary]")).toBeNull()
    expect(sectionCard("s-descripcion").textContent).not.toMatch(/pregunta|texto fijo|problema/)
    expect(sectionCard("s-descripcion").querySelector("section")!.className).toContain("ring-destructive")
    expect(sectionCard("s-metodologia").querySelector("section")!.className).not.toContain("ring-destructive")
  })

  it("la sección solo tiene «Más opciones de la sección» (icono) junto a su título, sin «Duplicar», y el asa de mover va a la izquierda de «Sección N de M»", async () => {
    await mountForm({ template: officialTemplate() })
    const section = sectionCard("s-descripcion")
    const named = (label: string): HTMLButtonElement | null => section.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)

    expect(named("Más opciones de la sección")!.textContent!.trim()).toBe("")
    expect(named("Duplicar la sección")).toBeNull()
    expect(named("Eliminar la sección")).toBeNull()
    expect(buttonIn(section, "Duplicar")).toBeUndefined()
    expect(section.querySelector("[data-section-title]")!.parentElement!.contains(named("Más opciones de la sección"))).toBe(true)

    const tab = section.querySelector<HTMLElement>("[data-section-number]")!
    const handle = section.querySelector<HTMLElement>("[data-drag-handle]")!
    expect(handle.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(section.querySelector("section")!.contains(handle)).toBe(false)
    expect(tab.textContent!.trim()).toBe("Sección 2 de 12")
  })

  it("«Contraer» y «Desplegar» no cambian lo guardado ni dejan pasos de deshacer", async () => {
    const template = officialTemplate()
    const { payload, onDirty } = await mountForm({ template })

    await pick(toggleOf("s-objetivos"))
    await pick(toggleOf("s-identificacion"))
    await pick(toggleOf("s-objetivos"))
    await pick(toggleOf("s-bibliografia"))

    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))
    expect(await nothingToUndo(payload)).toBe(true)
    expect(body().querySelector("[data-save-status]")!.textContent).toBe("Guardado")
    expect(onDirty).not.toHaveBeenCalledWith(true)
  })

  it("al agregar con «Agregar» la sección sigue abierta y la sección nueva se abre sola", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })

    await pick(toggleOf("s-evaluacion"))
    await addInSection("s-evaluacion", "Agregar pregunta")
    expect(keysOf(payload(), "evaluacion")).toHaveLength(3)
    expect(isOpen("s-evaluacion")).toBe(true)

    await addInSection("s-evaluacion", "Agregar sección")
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

    await undoShortcut()
    expect(payload().sections[1]!.fields[0]!.label).toBe("Descripción")
    expect(isOpen("s-descripcion")).toBe(true)
    expect(openSections()).toEqual(["s-identificacion", "s-descripcion"])
  })
})
