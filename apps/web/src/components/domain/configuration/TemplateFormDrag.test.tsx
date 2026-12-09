import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplateDraftPayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { addInSection, buttonIn, card, cardButton, mountForm, officialTemplate, openMenu, pick, sectionCard } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const keysOf = (payload: TemplateDraftPayload, section: string): string[] => payload.sections.find((item) => item.key === section)!.fields.map((field) => field.key)
const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const formSection = (id: string): HTMLElement => body().querySelector<HTMLElement>(`[data-form-section="${id}"]`)!
const handleOf = (root: Element): HTMLElement => root.querySelector<HTMLElement>("[data-drag-handle]")!
const menuItem = (text: string): HTMLElement | undefined => [...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.trim() === text)
const chooseInMenu = async (text: string): Promise<void> => {
  expect(menuItem(text), text).toBeTruthy()
  fireEvent.click(menuItem(text)!)
  await settle()
}
const drag = async (from: Element, target: Element, half: "upper" | "lower"): Promise<void> => {
  const handle = handleOf(from)
  expect(handle.getAttribute("draggable")).toBe("true")
  const rect = vi.spyOn(target, "getBoundingClientRect").mockReturnValue(new DOMRect(0, half === "upper" ? 0 : -100, 100, 100))
  fireEvent.dragStart(handle)
  fireEvent(target, new MouseEvent("dragover", { bubbles: true, cancelable: true, clientY: 0 }))
  fireEvent(target, new MouseEvent("drop", { bubbles: true, cancelable: true, clientY: 0 }))
  fireEvent.dragEnd(handle)
  rect.mockRestore()
  await settle()
}
const unfold = async (id: string): Promise<void> => {
  const toggle = sectionCard(id).querySelector<HTMLButtonElement>('[data-section-toggle][aria-label="Desplegar"]')
  if (toggle) await pick(toggle)
}
const undo = async (): Promise<void> => pick(cardButton(topBar(), "Deshacer")!)

describe("TemplateFormBuilder: arrastrar tarjetas y secciones", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("cada tarjeta y cada sección tiene un asa para arrastrar con su nombre", async () => {
    await mountForm({ template: officialTemplate() })

    expect(handleOf(card("f-descripcion")).getAttribute("aria-label")).toBe("Arrastrar para mover «Descripción»")
    expect(handleOf(sectionCard("s-objetivos")).getAttribute("aria-label")).toBe("Arrastrar para mover la sección «3. Objetivo(s) de la asignatura»")
  })

  it("arrastrar una tarjeta dentro de su sección da lo mismo que «Subir», en un paso de deshacer", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const before = JSON.stringify(payload())
    await unfold("s-metodologia")

    await drag(card("f-tecnicas_ensenanza"), card("f-metodologia"), "upper")
    expect(keysOf(payload(), "metodologia").slice(0, 2)).toEqual(["tecnicas_ensenanza", "metodologia"])
    const dragged = JSON.stringify(payload())

    await undo()
    expect(JSON.stringify(payload())).toBe(before)
    expect(cardButton(topBar(), "Deshacer")!.disabled).toBe(true)

    await openMenu(card("f-tecnicas_ensenanza").querySelector("[data-card-more]"))
    await chooseInMenu("Subir")
    expect(JSON.stringify(payload())).toBe(dragged)
  })

  it("soltar en la mitad de abajo de una tarjeta la deja después", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await unfold("s-metodologia")

    await drag(card("f-metodologia"), card("f-recursos_medios"), "lower")
    expect(keysOf(payload(), "metodologia")).toEqual(["tecnicas_ensenanza", "recursos_medios", "metodologia", "herramientas_tic", "ambientes_aprendizaje"])
  })

  it("arrastrar una tarjeta a una sección plegada la deja al final, la abre y da lo mismo que «Mover a otra sección»", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const before = JSON.stringify(payload())
    await unfold("s-metodologia")
    expect(sectionCard("s-descripcion").querySelector("[data-section-toggle]")!.getAttribute("aria-label")).toBe("Desplegar")

    await drag(card("f-tecnicas_ensenanza"), sectionCard("s-descripcion"), "upper")
    expect(keysOf(payload(), "descripcion")).toEqual(["descripcion", "tecnicas_ensenanza"])
    expect(sectionCard("s-descripcion").querySelector("[data-section-toggle]")!.getAttribute("aria-label")).toBe("Plegar")
    const dragged = JSON.stringify(payload())

    await undo()
    expect(JSON.stringify(payload())).toBe(before)
    expect(cardButton(topBar(), "Deshacer")!.disabled).toBe(true)

    await openMenu(card("f-tecnicas_ensenanza").querySelector("[data-card-more]"))
    fireEvent.keyDown(menuItem("Mover a otra sección")!, { key: "ArrowRight" })
    await settle()
    await chooseInMenu("2. Descripción de la asignatura")
    expect(JSON.stringify(payload())).toBe(dragged)
  })

  it("arrastrar una tarjeta sobre la cabecera de una sección abierta la deja al principio", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await unfold("s-metodologia")
    await unfold("s-objetivos")

    await drag(card("f-metodologia"), sectionCard("s-objetivos"), "upper")
    expect(keysOf(payload(), "objetivos")).toEqual(["metodologia", "objetivo_general", "objetivos_especificos"])
  })

  it("arrastrar una sección la cambia de lugar en un paso de deshacer, igual que moverla", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    const before = payload()

    await drag(sectionCard("s-bibliografia"), formSection("s-objetivos"), "upper")
    const order = before.sections.map((section) => section.key).filter((key) => key !== "bibliografia")
    order.splice(order.indexOf("objetivos"), 0, "bibliografia")
    expect(payload().sections.map((section) => section.key)).toEqual(order)
    expect(JSON.stringify(payload().sections.find((section) => section.key === "bibliografia"))).toBe(JSON.stringify(before.sections.find((section) => section.key === "bibliografia")))

    await undo()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(before))
    expect(cardButton(topBar(), "Deshacer")!.disabled).toBe(true)

    await drag(sectionCard("s-identificacion"), formSection("s-descripcion"), "lower")
    expect(payload().sections.slice(0, 2).map((section) => section.key)).toEqual(["descripcion", "identificacion"])
  })

  it("soltar una tarjeta en su mismo lugar no cambia nada", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const before = JSON.stringify(payload())

    await drag(card("f-formacion_docente"), card("f-formacion_docente"), "upper")
    await drag(card("f-formacion_docente"), card("f-formacion_docente"), "lower")
    await drag(sectionCard("s-identificacion"), formSection("s-identificacion"), "upper")

    expect(JSON.stringify(payload())).toBe(before)
    expect(cardButton(topBar(), "Deshacer")!.disabled).toBe(true)
    expect(body().querySelector("[data-save-status]")!.textContent).toBe("Guardado")
  })

  it("«Agregar» de una sección de más abajo deja la tarjeta al final de esa sección, sin importar la tarjeta elegida", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await unfold("s-metodologia")

    await pick(card("f-recursos_medios"))
    await addInSection("s-metodologia", "Agregar pregunta")
    const keys = keysOf(payload(), "metodologia")
    expect(keys.slice(0, 5)).toEqual(["metodologia", "tecnicas_ensenanza", "recursos_medios", "herramientas_tic", "ambientes_aprendizaje"])
    expect(keys).toHaveLength(6)

    await unfold("s-evaluacion")
    await addInSection("s-evaluacion", "Agregar texto fijo")
    expect(keysOf(payload(), "evaluacion")).toHaveLength(3)
    expect(keysOf(payload(), "evaluacion").slice(0, 2)).toEqual(["indicadores_evaluacion", "componentes_evaluacion"])
  })
})
