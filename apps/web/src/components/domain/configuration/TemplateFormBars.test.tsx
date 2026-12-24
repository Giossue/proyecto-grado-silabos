import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { body } from "@/components/domain/configuration/templateBuilderTesting"
import { card, mountForm, officialTemplate, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const bars = (): HTMLElement[] => [...body().querySelectorAll<HTMLElement>("[data-card-bar]")]

describe("Barra flotante y «+» entre tarjetas", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("la barra sale solo junto a la pregunta elegida", async () => {
    await mountForm({ template: officialTemplate() })
    expect(bars()).toHaveLength(0)

    await pick(card("f-descripcion"))
    expect(bars()).toHaveLength(1)
    expect(card("f-descripcion").parentElement!.querySelector("[data-card-bar]")).not.toBeNull()

    await pick(card("f-nombre_campus"))
    expect(bars()).toHaveLength(1)
    expect(card("f-nombre_campus").parentElement!.querySelector("[data-card-bar]")).not.toBeNull()
  })

  it("«Agregar pregunta» de la barra crea una pregunta vacía justo después de la elegida y la deja abierta", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const keys = (): string[] => payload().sections.flatMap((section) => section.fields.map((field) => field.key))
    const before = keys()
    await pick(card("f-nombre_campus"))
    await pick(bars()[0]!.querySelector<HTMLElement>("[data-card-bar-question]")!)

    const after = payload().sections.flatMap((section) => section.fields)
    expect(after).toHaveLength(before.length + 1)
    const at = after.findIndex((field) => field.key === "nombre_campus")
    expect(after[at + 1]!.label).toBe("")
    const created = document.body.querySelector<HTMLElement>("[data-field-card][data-selected]")!
    expect(created.querySelector<HTMLInputElement>("[data-card-name]")!.value).toBe("")
    expect(created.querySelector<HTMLInputElement>("[data-card-help]")!.labels![0]!.textContent).toBe("Descripción")
    expect(created.querySelector("[data-card-help]")!.hasAttribute("aria-invalid")).toBe(false)
  })

  it("«Agregar sección» de la barra crea una sección después de la que contiene la pregunta", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const before = payload().sections.map((section) => section.title)
    await pick(card("f-nombre_campus"))
    await pick(bars()[0]!.querySelector<HTMLElement>("[data-card-bar-section]")!)

    const titles = payload().sections.map((section) => section.title)
    expect(titles).toHaveLength(before.length + 1)
    expect(titles[1]).toBe("Nueva sección")
    expect(titles[0]).toBe(before[0])
  })

  it("el «+» entre tarjetas existe para celular y agrega una pregunta en ese lugar", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const rows = [...body().querySelectorAll<HTMLElement>("[data-card-insert-row]")]
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0]!.className).toContain("max-lg:flex")

    const first = payload().sections[0]!
    const before = first.fields.map((field) => field.key)
    await pick(body().querySelector<HTMLElement>("[data-card-insert]")!)
    const after = payload().sections[0]!.fields
    expect(after).toHaveLength(before.length + 1)
    expect(after[1]!.label).toBe("")
    expect(after[0]!.key).toBe(before[0])
  })
})
