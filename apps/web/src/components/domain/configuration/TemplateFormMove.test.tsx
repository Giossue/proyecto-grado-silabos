import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { body, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { card, mountForm, officialTemplate, openMenu, pick, sectionCard } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const buttons = (root: Element): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>("[data-move-buttons] button")]
const names = (): string[] => [...body().querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) => item.textContent!.trim())

describe("Las flechas de las tarjetas y secciones", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("van en la pestaña, solo con su icono, y nada se arrastra", async () => {
    await mountForm({ template: officialTemplate() })
    expect(buttons(sectionCard("s-objetivos")).map((button) => button.getAttribute("aria-label"))).toEqual(["Subir la sección «3. Objetivo(s) de la asignatura»", "Bajar la sección «3. Objetivo(s) de la asignatura»"])
    expect(buttons(card("f-descripcion")).map((button) => button.getAttribute("aria-label"))).toEqual(["Subir «Descripción»", "Bajar «Descripción»", "Mover «Descripción» a otra sección"])
    expect(buttons(card("f-descripcion")).map((button) => button.textContent)).toEqual(["", "", ""])
    expect(body().querySelector('[data-section-tab] [draggable="true"]')).toBeNull()
  })

  it("no están en los ajustes de la pregunta ni en «Más opciones de la sección»", async () => {
    await mountForm({ template: officialTemplate() })
    await openMenu(card("f-descripcion").querySelector("[data-card-more]"))
    expect(names().filter((name) => /Subir|Bajar|Mover/.test(name))).toEqual([])
  })

  it("cambian de lugar la sección en un paso de deshacer", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const keys = () => payload().sections.map((section) => section.key)
    const before = keys()
    const lowered = [before[0], before[2], before[1], ...before.slice(3)]
    await pick(buttons(sectionCard("s-descripcion"))[1]!)
    expect(keys()).toEqual(lowered)
    await pick(buttons(sectionCard("s-descripcion"))[0]!)
    expect(keys()).toEqual(before)
    await undoShortcut()
    expect(keys()).toEqual(lowered)
  })

  it("la primera no sube y la última no baja", async () => {
    await mountForm({ template: officialTemplate() })
    const sections = [...body().querySelectorAll("[data-section-card]")]
    const blocked = (root: Element) => buttons(root).map((button) => button.disabled)
    expect([blocked(sections[0]!), blocked(sections.at(-1)!)]).toEqual([[true, false], [false, true]])
  })
})
