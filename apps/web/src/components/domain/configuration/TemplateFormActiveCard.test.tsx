import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { chooseInCardMenu, card, mountForm, officialTemplate, pick, removeDialog } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const summary = (id: string): HTMLElement => card(id).querySelector<HTMLElement>("[data-card-summary]")!
const editing = (id: string): HTMLElement => card(id).querySelector<HTMLElement>("[data-card-editing]")!
const collapsed = (id: string): boolean => editing(id).classList.contains("hidden") && !summary(id).classList.contains("hidden")

describe("Tarjeta activa del constructor", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("sin elegir ninguna pregunta, todas son una línea con su nombre y su tipo, y el cuerpo sigue montado", async () => {
    await mountForm({ template: officialTemplate() })
    expect(collapsed("f-descripcion")).toBe(true)
    expect(collapsed("f-nombre_campus")).toBe(true)
    expect(summary("f-descripcion").textContent).toContain("Descripción")
    expect(card("f-nombre_campus").querySelector("[data-card-name]")).not.toBeNull()
    expect(card("f-nombre_campus").querySelector("[data-card-options]")).not.toBeNull()
  })

  it("un clic fuera de las tarjetas pliega la pregunta abierta; dentro de ella no", async () => {
    await mountForm({ template: officialTemplate() })
    await pick(card("f-descripcion"))
    await act(async () => {
      fireEvent.pointerDown(card("f-descripcion").querySelector("[data-card-name]")!)
    })
    expect(collapsed("f-descripcion")).toBe(false)
    await act(async () => {
      fireEvent.pointerDown(document.body)
    })
    expect(collapsed("f-descripcion")).toBe(true)
  })

  it("con un menú abierto, un clic fuera solo lo cierra y la pregunta sigue abierta", async () => {
    await mountForm({ template: officialTemplate() })
    await pick(card("f-descripcion"))
    const menu = document.createElement("div")
    menu.setAttribute("role", "menu")
    document.body.append(menu)
    await act(async () => {
      fireEvent.pointerDown(document.body)
    })
    menu.remove()
    expect(collapsed("f-descripcion")).toBe(false)
  })

  it("al elegir una se abre y las demás se quedan plegadas; al elegir otra, la anterior se pliega", async () => {
    await mountForm({ template: officialTemplate() })
    await pick(card("f-descripcion"))
    expect(collapsed("f-descripcion")).toBe(false)
    expect(collapsed("f-nombre_campus")).toBe(true)

    await pick(card("f-nombre_campus"))
    expect(collapsed("f-nombre_campus")).toBe(false)
    expect(collapsed("f-descripcion")).toBe(true)
  })

  it("la línea de una pregunta plegada se abre con su botón", async () => {
    await mountForm({ template: officialTemplate() })
    const open = summary("f-descripcion")
    expect(open.getAttribute("aria-label")).toBe("Abrir «Descripción»")
    await pick(open)
    expect(collapsed("f-descripcion")).toBe(false)
  })

  it("el pie fijo trae «Obligatoria», «Duplicar» y «Eliminar», y «Obligatoria» se ve en la línea plegada", async () => {
    await mountForm({ template: officialTemplate() })
    await pick(card("f-descripcion"))
    const footer = card("f-descripcion").querySelector<HTMLElement>("[data-card-footer]")!
    expect(footer.querySelector('[aria-label="Duplicar"]')).not.toBeNull()
    expect(footer.querySelector('[aria-label="Eliminar"]')).not.toBeNull()
    expect(footer.querySelector('[aria-label="Ajustes"]')).not.toBeNull()
    const required = footer.querySelector<HTMLElement>("[data-card-required]")!
    expect(required.getAttribute("role")).toBe("switch")

    const before = required.getAttribute("aria-checked") === "true"
    await chooseInCardMenu("f-descripcion", "Obligatoria")
    expect(card("f-descripcion").querySelector("[data-card-required]")!.getAttribute("aria-checked")).toBe(before ? "false" : "true")
    await pick(card("f-nombre_campus"))
    expect(summary("f-descripcion").textContent?.includes("Obligatoria")).toBe(!before)
  })

  it("«Eliminar» del pie pide confirmación antes de quitar la pregunta", async () => {
    await mountForm({ template: officialTemplate() })
    await chooseInCardMenu("f-descripcion", "Eliminar")
    expect(removeDialog()).not.toBeNull()
  })
})
