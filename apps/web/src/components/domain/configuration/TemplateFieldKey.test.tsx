import { act } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { card, mountForm, officialTemplate, pick } from "@/components/domain/configuration/templateFormTesting"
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

describe("Clave de una pregunta nueva", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("se arma con el nombre que se escribe, sin repetirse, y no cambia al renombrar una ya guardada", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const keys = (): string[] => payload().sections.flatMap((section) => section.fields.map((field) => field.key))
    const addAfter = async (): Promise<HTMLInputElement> => {
      await pick(body().querySelector<HTMLElement>("[data-card-bar-question]")!)
      return document.body.querySelector<HTMLElement>("[data-field-card][data-selected]")!.querySelector<HTMLInputElement>("[data-card-name]")!
    }
    await pick(card("f-nombre_campus"))
    expect(keys().filter((key) => key === "pregunta")).toHaveLength(0)

    const first = await addAfter()
    expect(keys()).toContain("pregunta")
    await typeIn(first, "Correo institucional")
    expect(keys()).toContain("correo_institucional")
    expect(keys()).not.toContain("pregunta")

    const second = await addAfter()
    await typeIn(second, "Correo institucional")
    expect(keys().filter((key) => key.startsWith("correo_institucional"))).toEqual(["correo_institucional", "correo_institucional_2"])

    const before = keys()
    await typeIn(card("f-nombre_campus").querySelector<HTMLInputElement>("[data-card-name]")!, "Otro nombre del campus")
    expect(keys()).toEqual(before)
  })
})
