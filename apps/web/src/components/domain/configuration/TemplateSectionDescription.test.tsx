import { act } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { mountForm, officialTemplate, openMenu, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const typeIn = async (input: HTMLInputElement, value: string): Promise<void> => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  setter.call(input, value)
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await settle()
}

describe("Descripción de la sección", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("se activa desde el menú de la sección, se guarda en `descripcion` y desmarcarla la borra", async () => {
    const { handle } = await mountForm({ template: officialTemplate() })
    const first = () => handle.current!.form().secciones[0]!
    expect(first()).not.toHaveProperty("descripcion")

    await openMenu(body().querySelector("[data-section-more]"))
    await pick([...body().querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')].find((item) => item.textContent?.trim() === "Descripción")!)
    await typeIn(body().querySelector<HTMLInputElement>("[data-section-description]")!, "  Datos generales de la asignatura  ")
    expect(first().descripcion).toBe("Datos generales de la asignatura")

    await openMenu(body().querySelector("[data-section-more]"))
    await pick([...body().querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')].find((item) => item.textContent?.trim() === "Descripción")!)
    expect(body().querySelector("[data-section-description]")).toBeNull()
    expect(first()).not.toHaveProperty("descripcion")
  })
})
