import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { body } from "@/components/domain/configuration/templateBuilderTesting"
import { mountForm, officialTemplate, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const dialog = (): HTMLElement | null => document.body.querySelector<HTMLElement>("[data-order-dialog]")
const openDialog = async (): Promise<void> => {
  const more = body().querySelector<HTMLElement>("[data-section-more]")!
  await pick(more)
  await pick(document.body.querySelector<HTMLElement>("[data-section-reorder]")!)
}
const click = async (element: Element | null): Promise<void> => {
  await act(async () => {
    fireEvent.click(element!)
  })
}

describe("Reordenar las secciones", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("sube y baja en el diálogo y solo «Guardar» cambia el orden; Cancelar lo deja igual", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const before = payload().sections.map((section) => section.title)
    expect(before.length).toBeGreaterThan(2)

    await openDialog()
    expect(dialog()!.textContent).toContain("Reordenar las secciones")
    await click(dialog()!.querySelectorAll("[data-order-down]")[0]!)
    const names = [...dialog()!.querySelectorAll("[data-order-item]")].map((item) => item.querySelector("span.flex-1")!.textContent)
    expect(names.slice(0, 2)).toEqual([before[1], before[0]])
    await click([...dialog()!.querySelectorAll("button")].find((button) => button.textContent === "Cancelar")!)
    expect(payload().sections.map((section) => section.title)).toEqual(before)

    await openDialog()
    await click(dialog()!.querySelectorAll("[data-order-down]")[0]!)
    await click(dialog()!.querySelector("[data-order-save]"))
    expect(payload().sections.map((section) => section.title).slice(0, 2)).toEqual([before[1], before[0]])
    expect(dialog()).toBeNull()
  })
})
