import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplateDraftPayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { card, chooseInCardMenu, mountForm, officialTemplate, openMenu, pick } from "@/components/domain/configuration/templateFormTesting"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const TARGET = "f-descripcion"
const listed = () => [...body().querySelectorAll<HTMLElement>('[role="option"]')]
const builder = (): HTMLElement => card(TARGET).querySelector<HTMLElement>("[data-condition-builder]")!
const rule = (index: number): HTMLElement => builder().querySelector<HTMLElement>(`[data-condition-rule="${index}"]`)!
const chooseIn = async (root: HTMLElement, selector: string, label: string): Promise<void> => {
  await openMenu(root.querySelector(selector))
  const found = listed().find((item) => item.textContent?.trim() === label)
  if (!found) throw new Error(`Sin «${label}»; hay: ${listed().map((item) => item.textContent).join(" | ")}`)
  await openMenu(found)
}
const typeIn = async (input: HTMLInputElement, value: string): Promise<void> => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  setter.call(input, value)
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await settle()
}
const formOf = (payload: TemplateDraftPayload) =>
  templateFormSchema.parse(formFromSections(payload.sections.map((section) => ({ key: section.key, title: section.title, ai_reads: section.ai_reads, fields: section.fields }))))
const questionOf = (payload: TemplateDraftPayload) => formOf(payload).secciones.flatMap((section) => section.preguntas).find((item) => item.clave === "descripcion")!

describe("«Mostrar solo si…» en la pregunta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("elegir pregunta, comparación y opciones guarda la regla; con dos reglas, Y u O; quitarlas deja la pregunta sin condición", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseInCardMenu(TARGET, "Mostrar solo si…")
    expect(builder()).not.toBeNull()
    expect(questionOf(payload())).not.toHaveProperty("mostrar_si")

    await chooseIn(rule(0), "[data-condition-source]", "Campus universitario")
    await chooseIn(rule(0), "[data-condition-test]", "es")
    const first = rule(0).querySelector<HTMLInputElement>('[data-condition-options] [role="checkbox"]') ?? rule(0).querySelector<HTMLElement>('[data-condition-options] button[role="checkbox"]')
    await pick(first as HTMLElement)
    expect(questionOf(payload())).toMatchObject({ mostrar_si: { pregunta: "nombre_campus", opciones: [expect.any(String)] } })

    await pick(builder().querySelector<HTMLElement>("[data-condition-add]")!)
    expect(builder().querySelectorAll("[data-condition-rule]")).toHaveLength(2)
    await chooseIn(rule(1), "[data-condition-source]", "Campus universitario")
    await chooseIn(rule(1), "[data-condition-test]", "no está vacía")
    expect(questionOf(payload())).toMatchObject({ condiciones: { union: "o", reglas: [{ prueba: "es" }, { prueba: "no_vacia" }] } })
    await chooseIn(builder(), "[data-condition-union]", "se cumplen todas")
    expect(questionOf(payload())).toMatchObject({ condiciones: { union: "y" } })

    await pick(rule(1).querySelector<HTMLElement>("[data-condition-remove-rule]")!)
    expect(questionOf(payload())).toMatchObject({ mostrar_si: { pregunta: "nombre_campus" } })
    await pick(rule(0).querySelector<HTMLElement>("[data-condition-remove-rule]")!)
    const target = questionOf(payload())
    expect(target).not.toHaveProperty("mostrar_si")
    expect(target).not.toHaveProperty("condiciones")
  })
})
