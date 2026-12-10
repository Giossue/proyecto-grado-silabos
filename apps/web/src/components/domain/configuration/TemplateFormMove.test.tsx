import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { body, settle, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { card, mountForm, officialTemplate, openMenu, sectionCard } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const mover = (root: Element): HTMLElement => root.querySelector<HTMLElement>("[data-move-menu]")!
const items = (): HTMLElement[] => [...body().querySelectorAll<HTMLElement>('[role="menuitem"]')]
const names = (): string[] => items().map((item) => item.textContent!.trim())
const choose = async (root: Element, name: string): Promise<void> => {
  await openMenu(mover(root))
  fireEvent.click(items().find((item) => item.textContent!.trim() === name)!)
  await settle()
}
const close = async (): Promise<void> => {
  fireEvent.keyDown(document.activeElement ?? body(), { key: "Escape" })
  await settle()
}

describe("El menú de mover de las tarjetas y secciones", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("está en los puntos de cada pestaña, dice qué mueve y no se arrastra", async () => {
    await mountForm({ template: officialTemplate() })
    expect(mover(card("f-descripcion")).getAttribute("aria-label")).toBe("Mover «Descripción»")
    expect(mover(sectionCard("s-objetivos")).getAttribute("aria-label")).toBe("Mover la sección «3. Objetivo(s) de la asignatura»")
    expect(body().querySelector('[data-section-tab] [draggable="true"], [data-move-menu][draggable="true"]')).toBeNull()

    await openMenu(mover(card("f-descripcion")))
    expect(names()).toEqual(["Subir", "Bajar", "Mover a otra sección"])
    await close()
    await openMenu(mover(sectionCard("s-objetivos")))
    expect(names()).toEqual(["Subir", "Bajar"])
  })

  it("el menú de ajustes de la pregunta ya no los lleva", async () => {
    await mountForm({ template: officialTemplate() })
    await openMenu(card("f-descripcion").querySelector("[data-card-more]"))
    expect(names()).toEqual(["Más ajustes…", "Duplicar", "Eliminar"])
  })

  it("«Subir» y «Bajar» cambian de lugar la sección en un paso de deshacer", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const keys = () => payload().sections.map((section) => section.key)
    const before = keys()
    await choose(sectionCard("s-descripcion"), "Bajar")
    expect(keys()).toEqual([before[0], before[2], before[1], ...before.slice(3)])
    await choose(sectionCard("s-descripcion"), "Subir")
    expect(keys()).toEqual(before)
    await undoShortcut()
    expect(keys()).toEqual([before[0], before[2], before[1], ...before.slice(3)])
  })

  it("la primera no sube y la última no baja", async () => {
    await mountForm({ template: officialTemplate() })
    const ids = [...body().querySelectorAll("[data-section-card]")].map((section) => section.getAttribute("data-section-card"))
    const blocked = async (id: string): Promise<boolean[]> => {
      await openMenu(mover(sectionCard(id)))
      const found = items().map((item) => item.hasAttribute("data-disabled"))
      await close()
      return found
    }
    expect([await blocked(ids[0]!), await blocked(ids.at(-1)!)]).toEqual([[true, false], [false, true]])
  })
})
