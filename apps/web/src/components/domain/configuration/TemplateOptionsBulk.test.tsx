import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { card, mountForm, officialTemplate, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const ID = "f-nombre_campus"
const titles = (root: ParentNode): string[] => [...root.querySelectorAll<HTMLInputElement>("[data-card-options] ul input")].map((input) => input.value)
const dialog = (): HTMLElement | null => document.body.querySelector<HTMLElement>("[data-bulk-dialog]")
const write = async (text: string): Promise<void> => {
  await act(async () => {
    fireEvent.change(dialog()!.querySelector<HTMLTextAreaElement>("[data-bulk-text]")!, { target: { value: text } })
  })
  await settle()
}

describe("Edición masiva y opciones rápidas", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("«Edición masiva» muestra las opciones una por línea y al guardar deja exactamente esas", async () => {
    await mountForm({ template: officialTemplate() })
    const before = titles(card(ID))
    await pick(card(ID))
    await pick(card(ID).querySelector<HTMLElement>("[data-option-bulk]")!)
    expect(dialog()!.querySelector<HTMLTextAreaElement>("[data-bulk-text]")!.value).toBe(before.join("\n"))

    await write(`${before[0]}\nSede nueva\n${before[0]}`)
    await pick(dialog()!.querySelector<HTMLElement>("[data-bulk-apply]")!)
    expect(titles(card(ID))).toEqual([before[0], "Sede nueva"])
    expect(dialog()).toBeNull()
  })

  it("«Agregar «Otro»» y «Agregar «Ninguna de las anteriores»» ponen esa opción y se ocultan al existir", async () => {
    await mountForm({ template: officialTemplate() })
    await pick(card(ID))
    const quick = (): HTMLElement[] => [...card(ID).querySelectorAll<HTMLElement>("[data-option-quick]")]
    expect(quick().map((button) => button.textContent)).toEqual(["Agregar «Otro»", "Agregar «Ninguna de las anteriores»"])
    await pick(quick()[0]!)
    expect(titles(card(ID)).at(-1)).toBe("Otro")
    expect(quick().map((button) => button.textContent)).toEqual(["Agregar «Ninguna de las anteriores»"])
    expect(body()).toBeTruthy()
  })
})
