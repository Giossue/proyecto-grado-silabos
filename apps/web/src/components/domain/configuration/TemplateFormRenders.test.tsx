import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { settle } from "@/components/domain/configuration/templateBuilderTesting"
import { card, mountForm, officialTemplate, pick, sectionCard, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

const renders = vi.hoisted(() => new Map<string, number>())

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))
vi.mock("@/components/domain/configuration/TemplateFormCard", async (original) => {
  const actual = await original<typeof import("@/components/domain/configuration/TemplateFormCard")>()
  function CountedCard(props: Parameters<typeof actual.TemplateFormCard>[0]) {
    renders.set(props.field.id, (renders.get(props.field.id) ?? 0) + 1)
    return actual.TemplateFormCard(props)
  }
  return { ...actual, TemplateFormCard: CountedCard }
})

const toggleOf = (id: string): HTMLButtonElement => sectionCard(id).querySelector<HTMLButtonElement>("[data-section-toggle]")!
const rendered = (): string[] => [...renders.entries()].filter(([, count]) => count > 0).map(([id]) => id).sort()

describe("TemplateFormBuilder: solo se vuelve a dibujar lo que cambia", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
    renders.clear()
  })

  it("plegar o desplegar una sección no vuelve a dibujar ninguna tarjeta", async () => {
    await mountForm({ template: officialTemplate() })
    expect(renders.size).toBeGreaterThan(10)

    renders.clear()
    await pick(toggleOf("s-descripcion"))
    expect(toggleOf("s-descripcion").getAttribute("aria-expanded")).toBe("true")
    expect(rendered()).toEqual([])

    renders.clear()
    await pick(toggleOf("s-descripcion"))
    expect(toggleOf("s-descripcion").getAttribute("aria-expanded")).toBe("false")
    expect(rendered()).toEqual([])
  })

  it("elegir una tarjeta vuelve a dibujar solo la anterior y la nueva", async () => {
    await mountForm({ template: officialTemplate() })
    await pick(card("f-descripcion"))
    expect(card("f-descripcion").hasAttribute("data-selected")).toBe(true)

    renders.clear()
    fireEvent.pointerDown(card("f-objetivo_general"))
    await settle()
    expect(card("f-objetivo_general").hasAttribute("data-selected")).toBe(true)
    expect(card("f-descripcion").hasAttribute("data-selected")).toBe(false)
    expect(rendered()).toEqual(["f-descripcion", "f-objetivo_general"])
  })

  it("una tarjeta que no se volvió a dibujar sigue escribiendo sobre el borrador actual", async () => {
    const form = await mountForm({ template: officialTemplate() })
    await typeIn(card("f-nombre_campus").querySelector("[data-card-name]"), "Campus")
    await pick(toggleOf("s-descripcion"))
    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Programa")

    const fields = form.payload().sections.flatMap((section) => section.fields)
    expect(fields.find((field) => field.key === "nombre_campus")?.label).toBe("Campus")
    expect(fields.find((field) => field.key === "descripcion")?.label).toBe("Programa")
  })
})
