import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { body } from "@/components/domain/configuration/templateBuilderTesting"
import { mountForm, officialTemplate } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const openLogic = async (): Promise<void> => {
  const radio = [...body().querySelectorAll<HTMLElement>('[role="radio"]')].find((item) => item.textContent?.includes("Lógica"))!
  await act(async () => {
    fireEvent.click(radio)
  })
}

describe("Pestaña «Lógica»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("lista las preguntas de cada sección y marca las que siempre se muestran", async () => {
    await mountForm({ template: officialTemplate() })
    expect(body().querySelector("[data-logic-view]")).toBeNull()
    await openLogic()
    expect(body().querySelector("[data-logic-view]")).not.toBeNull()
    expect(body().querySelector("[data-form-section]")).toBeNull()
    expect(body().querySelectorAll("[data-logic-section]").length).toBeGreaterThan(0)
    expect(body().querySelectorAll("[data-logic-always]").length).toBeGreaterThan(0)
  })
})
