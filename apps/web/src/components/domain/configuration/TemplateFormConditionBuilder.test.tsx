import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { saveTemplateForm, type TemplateDraftPayload } from "@/api/template"
import { body } from "@/components/domain/configuration/templateBuilderTesting"
import { card, chooseInCardMenu, mountForm, officialTemplate, openMenu, pick, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import { setConditionData } from "@/lib/templateGoals"
import { toast } from "@/lib/toast"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const TARGET = "f-descripcion"
const savable = (): ReturnType<typeof officialTemplate> => {
  const template = officialTemplate()
  return { ...template, sections: template.sections.map((section) => ({ ...section, fields: section.fields.map((field) => ({ ...field, label: field.label.trim() || field.key })) })) }
}
const listed = () => [...body().querySelectorAll<HTMLElement>('[role="option"]')]
const builder = (): HTMLElement => card(TARGET).querySelector<HTMLElement>("[data-condition-builder]")!
const rule = (index: number): HTMLElement => builder().querySelector<HTMLElement>(`[data-condition-rule="${index}"]`)!
const openSources = async (root: HTMLElement): Promise<void> => pick(root.querySelector<HTMLElement>("[data-condition-source]")!)
const searchSource = async (text: string): Promise<void> => typeIn(body().querySelector('input[aria-label="Buscar una pregunta o un dato"]'), text)
const chooseIn = async (root: HTMLElement, selector: string, label: string): Promise<void> => {
  if (selector === "[data-condition-source]") {
    await openSources(root)
    return pick(listed().find((item) => item.textContent?.trim() === label)!)
  }
  await openMenu(root.querySelector(selector))
  const found = listed().find((item) => item.textContent?.trim() === label)
  if (!found) throw new Error(`Sin «${label}»; hay: ${listed().map((item) => item.textContent).join(" | ")}`)
  await openMenu(found)
}
const formOf = (payload: TemplateDraftPayload) =>
  templateFormSchema.parse(formFromSections(payload.sections.map((section) => ({ key: section.key, title: section.title, fields: section.fields }))))
const questionOf = (payload: TemplateDraftPayload) => formOf(payload).secciones.flatMap((section) => section.preguntas).find((item) => item.clave === "descripcion")!

describe("«Mostrar solo si…» en la pregunta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })
  afterEach(() => {
    setConditionData([])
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

  it("también compara un dato del sistema: el número, con un número, y el texto, por su texto", async () => {
    setConditionData([{ key: "horas_practicas", label: "Horas de prácticas (APE)", numeric: true }, { key: "modalidad_estudio", label: "Modalidad de estudio", numeric: false }])
    const { payload } = await mountForm({ template: officialTemplate() })
    await chooseInCardMenu(TARGET, "Mostrar solo si…")

    await openSources(rule(0))
    expect(body().querySelector('[role="listbox"]')!.getAttribute("aria-label")).toBe("Pregunta o dato")
    expect([...body().querySelectorAll("[cmdk-group-heading]")].map((item) => item.textContent)).toEqual(["Preguntas", "Datos del sistema"])
    await searchSource("PRACTICAS")
    expect(listed().map((item) => item.textContent?.trim())).toEqual(["Horas de prácticas (APE)"])
    await pick(listed()[0]!)
    await openMenu(rule(0).querySelector("[data-condition-test]"))
    expect(listed().map((item) => item.textContent?.trim())).toEqual(["es igual a", "es distinta de", "es mayor que", "es menor que", "es mayor o igual que", "es menor o igual que"])
    await openMenu(listed().find((item) => item.textContent?.trim() === "es mayor que")!)
    const value = rule(0).querySelector<HTMLInputElement>("[data-condition-value]")!
    await typeIn(value, "muchas")
    expect(questionOf(payload())).not.toHaveProperty("condiciones")
    await typeIn(value, "0")
    expect(questionOf(payload())).toMatchObject({ condiciones: { union: "o", reglas: [{ dato: "horas_practicas", prueba: "mayor", valor: "0" }] } })
    expect(card(TARGET).querySelector("[data-condition-tag]")!.textContent).toBe("Se muestra si: «Horas de prácticas (APE)» es mayor que «0»")

    await chooseIn(rule(0), "[data-condition-source]", "Modalidad de estudio")
    await chooseIn(rule(0), "[data-condition-test]", "contiene")
    await typeIn(rule(0).querySelector<HTMLInputElement>("[data-condition-value]")!, "línea")
    expect(questionOf(payload())).toMatchObject({ condiciones: { reglas: [{ dato: "modalidad_estudio", prueba: "contiene", valor: "línea" }] } })
  })

  it("no marca nada en rojo hasta que se intenta guardar con la regla a medias; ahí lo dice, lleva a ella y no guarda", async () => {
    setConditionData([{ key: "horas_practicas", label: "Horas de prácticas (APE)", numeric: true }])
    const { payload } = await mountForm({ template: savable() })
    await typeIn(card(TARGET).querySelector("[data-card-name]"), "Descripción nueva")
    const save = (): Promise<void> => pick(body().querySelector<HTMLElement>('[data-tour="template-save"]')!)
    const marked = () => [...builder().querySelectorAll('[aria-invalid="true"]')]

    await chooseInCardMenu(TARGET, "Mostrar solo si…")
    expect(marked()).toEqual([])
    await chooseIn(rule(0), "[data-condition-source]", "Horas de prácticas (APE)")
    expect(marked()).toEqual([])
    expect(builder().querySelector("[data-condition-unfinished]")).toBeNull()

    await save()
    expect(saveTemplateForm).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith("Complete la regla de «Mostrar solo si…» o quítela")
    expect(marked()).toEqual([rule(0).querySelector("[data-condition-test]")])
    expect(document.activeElement).toBe(marked()[0])
    expect(builder().querySelector("[data-condition-unfinished]")!.textContent).toBe("Complete la regla o quítela")

    await chooseIn(rule(0), "[data-condition-test]", "es mayor que")
    await typeIn(rule(0).querySelector("[data-condition-value]"), "0")
    expect(marked()).toEqual([])
    expect(questionOf(payload())).toMatchObject({ condiciones: { reglas: [{ dato: "horas_practicas", prueba: "mayor", valor: "0" }] } })
    await save()
    expect(saveTemplateForm).toHaveBeenCalledTimes(1)
  })

  it("una regla en blanco no estorba: ni impide guardar ni borra las que ya están", async () => {
    setConditionData([{ key: "horas_practicas", label: "Horas de prácticas (APE)", numeric: true }])
    const { payload } = await mountForm({ template: savable() })
    await chooseInCardMenu(TARGET, "Mostrar solo si…")
    await chooseIn(rule(0), "[data-condition-source]", "Horas de prácticas (APE)")
    await chooseIn(rule(0), "[data-condition-test]", "es mayor que")
    await typeIn(rule(0).querySelector("[data-condition-value]"), "0")
    await pick(builder().querySelector<HTMLElement>("[data-condition-add]")!)
    await typeIn(rule(0).querySelector("[data-condition-value]"), "10")

    expect(builder().querySelectorAll("[data-condition-rule]")).toHaveLength(2)
    expect(questionOf(payload())).toMatchObject({ condiciones: { reglas: [{ dato: "horas_practicas", prueba: "mayor", valor: "10" }] } })
    await pick(body().querySelector<HTMLElement>('[data-tour="template-save"]')!)
    expect(saveTemplateForm).toHaveBeenCalledTimes(1)
  })

  it("un dato no se confunde con una pregunta que se llame «Sistema»", async () => {
    setConditionData([{ key: "nombre_facultad", label: "Nombre de la facultad", numeric: false }])
    const template = officialTemplate()
    const sections = template.sections.map((section) => ({ ...section, fields: section.fields.map((field) => (field.key === "nombre_campus" ? { ...field, id: "sistema" } : field)) }))
    const { payload } = await mountForm({ template: { ...template, sections } })
    await chooseInCardMenu(TARGET, "Mostrar solo si…")
    await chooseIn(rule(0), "[data-condition-source]", "Nombre de la facultad")
    await chooseIn(rule(0), "[data-condition-test]", "no está vacía")
    expect(questionOf(payload())).toMatchObject({ condiciones: { reglas: [{ dato: "nombre_facultad", prueba: "no_vacia" }] } })
  })

  it("avisa si el dato de la condición ya no existe", async () => {
    const template = officialTemplate()
    const sections = template.sections.map((section) => ({ ...section, fields: section.fields.map((field) => (field.id === TARGET ? { ...field, show_if: { response: "sistema:retirado", options: [], union: "o" as const, rules: [{ response: "sistema:retirado", test: "vacia" as const }] } } : field)) }))
    await mountForm({ template: { ...template, sections } })
    expect(card(TARGET).querySelector("[data-condition-tag]")!.textContent).toBe("El dato de la condición ya no existe")
  })

  it("«Elegir y mostrar» ya no es un tipo del menú, ni hay «Responde el sistema»", async () => {
    await mountForm({ template: officialTemplate() })
    await openMenu(card(TARGET).querySelector("[data-card-type]"))
    const labels = [...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].map((item) => item.textContent?.trim())
    expect(labels).toContain("Elegir una")
    expect(labels).not.toContain("Elegir y mostrar")
    await pick([...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((item) => item.textContent?.trim() === "Elegir una")!)
    await openMenu(card(TARGET).querySelector("[data-card-more]"))
    const items = [...body().querySelectorAll<HTMLElement>('[role^="menuitem"]')].map((item) => item.textContent?.trim())
    expect(items).not.toContain("Responde el sistema")
    expect(items).toContain("Mostrar solo si…")
  })
})
