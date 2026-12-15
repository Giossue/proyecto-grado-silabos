import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { setTemplateGoals } from "@/lib/templateGoals"
import { buttonIn, card, chooseInCardMenu, confirmRemove, mountForm, openMenu, pick, removeDialog, typeIn } from "@/components/domain/configuration/templateFormTesting"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
type Field = Template["sections"][number]["fields"][number]

const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
const question = (id: string, label: string) => ({ id, key: id, label, quien_llena: "carrera", content: plain }) as Field
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [question("antes", "Antes"), question("tiene", "Discapacidad"), question("tipo", "Tipo"), question("detalle", "Detalle")] }],
}

const menuItem = (name: string): HTMLElement => [...body().querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((item) => item.textContent!.trim() === name)!
const choose = async (id: string, type: string): Promise<void> => {
  await openMenu(card(id).querySelector("[data-card-type]"))
  await pick(menuItem(type))
}
const row = (option: string): HTMLElement => card("tiene").querySelector<HTMLElement>(`[data-option-shows="${option}"]`)!
const nested = (): string[] => [...body().querySelectorAll("[data-nested]:has([data-nest-line]) [data-field-card]")].map((item) => item.getAttribute("data-field-card")!)
const addTo = async (option: string, name: string): Promise<string> => {
  await pick(row(option).querySelector("button")!)
  const created = document.activeElement!.closest("[data-field-card]")!.getAttribute("data-field-card")!
  await typeIn(card(created).querySelector("[data-card-name]"), name)
  return created
}
const form = (payload: TemplateDraftPayload) => templateFormSchema.parse(formFromSections(payload.sections)).secciones[0]!.preguntas
const tag = (id: string) => card(id).querySelector("[data-condition-tag]")?.textContent?.trim()
const choices = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }, { const: "o3", title: "Tal vez" }]
const asks: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", id: "tiene", options: choices, value: null } as never }] }] }
const shownIf = (id: string, label: string, options: string[]) => ({ ...question(id, label), show_if: { response: "tiene", options } }) as Field
const linked: Template = { ...template, sections: [{ ...template.sections[0]!, fields: [{ ...question("tiene", "Discapacidad"), content: asks }, shownIf("cual", "Cuál", ["o1"]), shownIf("desde", "Desde cuándo", ["o1", "o3"]), question("detalle", "Detalle")] }] }
const options = (): string[] => [...card("tiene").querySelectorAll<HTMLInputElement>("[data-card-options] input")].map((input) => input.value)
const removeOption = async (title: string): Promise<void> => {
  const input = [...card("tiene").querySelectorAll<HTMLInputElement>("[data-card-options] input")].find((item) => item.value === title)!
  await pick(buttonIn(input.closest("li")!, "Quitar")!)
}
const confirmation = (): HTMLElement | null => body().querySelector<HTMLElement>('[role="alertdialog"]')
const conditionOf = (payload: TemplateDraftPayload, key: string) => payload.sections[0]!.fields.find((field) => field.key === key)!.show_if

describe("Elegir y mostrar", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
  })
  afterEach(() => {
    setTemplateGoals([])
    vi.useRealTimers()
  })

  it("empieza con «Sí» y «No», y cada opción agrega sus propias preguntas, debajo y con una línea que las une", async () => {
    const { payload } = await mountForm({ template })
    await choose("tiene", "Elegir y mostrar")
    expect([...card("tiene").querySelectorAll<HTMLInputElement>("[data-card-options] input")].map((input) => input.value)).toEqual(["Sí", "No"])

    const tipo = await addTo("o1", "Cuál")
    const detalle = await addTo("o1", "Detalle de cuál")
    const otra = await addTo("o2", "Por qué no")

    expect(row("o1").textContent).toContain("Muestra «Cuál», «Detalle de cuál»")
    expect(row("o2").textContent).toContain("Muestra «Por qué no»")
    expect(nested()).toEqual([tipo, detalle, otra])
    expect([...body().querySelectorAll("[data-card-number]")].map((item) => item.textContent)).toEqual(["1", "2", "2.1", "2.2", "2.3", "3", "4"].map((number) => `Pregunta ${number}`))
    expect([tag(tipo), tag(otra), tag("antes")]).toEqual(["Se muestra si: «Discapacidad» es «Sí»", "Se muestra si: «Discapacidad» es «No»", undefined])
    const condition = card(tipo).querySelector("[data-card-condition]")!
    expect(condition.compareDocumentPosition(card(tipo).querySelector("[data-card-name]")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(condition.querySelector("svg")).toHaveClass("lucide-eye")
    const holder = card(tipo).closest<HTMLElement>("[data-nested]")!
    expect(holder).toHaveClass("[--nest:calc(var(--spacing)*4+2px)]", "sm:[--nest:calc(var(--spacing)*6+2px)]")
    const sectionRail = card(tipo).closest("[data-section-body]")!
    expect(holder.querySelector("[data-nest-line]")).toHaveClass(sectionRail.classList.contains("border-primary/40") ? "bg-primary/40" : "bg-border")
    expect(form(payload()).map(({ nombre, mostrar_si }) => [nombre, mostrar_si?.opciones])).toEqual([
      ["Antes", undefined],
      ["Discapacidad", undefined],
      ["Cuál", ["Sí"]],
      ["Detalle de cuál", ["Sí"]],
      ["Por qué no", ["No"]],
      ["Tipo", undefined],
      ["Detalle", undefined],
    ])
  })

  it("sus preguntas se mueven con ella, no salen de ella y se eliminan con ella", async () => {
    const { payload } = await mountForm({ template })
    await choose("tiene", "Elegir y mostrar")
    const cual = await addTo("o1", "Cuál")
    const names = () => payload().sections[0]!.fields.map(({ label }) => label)

    expect(card(cual).querySelector<HTMLButtonElement>("[data-move-up]")!.disabled).toBe(true)
    expect(card(cual).querySelector<HTMLButtonElement>("[data-move-down]")!.disabled).toBe(true)
    await pick(card("tiene").querySelector<HTMLElement>("[data-move-up]")!)
    expect(names()).toEqual(["Discapacidad", "Cuál", "Antes", "Tipo", "Detalle"])
    await pick(card("antes").querySelector<HTMLElement>("[data-move-up]")!)
    expect(names()).toEqual(["Antes", "Discapacidad", "Cuál", "Tipo", "Detalle"])

    await chooseInCardMenu("tiene", "Eliminar")
    expect(removeDialog()!.textContent).toContain("También se eliminará la pregunta que muestra")
    await confirmRemove()
    expect(names()).toEqual(["Antes", "Tipo", "Detalle"])
  })

  it("en el menú de tipo, el tipo elegido lleva un visto, como los demás menús", async () => {
    await mountForm({ template })
    await choose("tiene", "Elegir y mostrar")
    await openMenu(card("tiene").querySelector("[data-card-type]"))
    const chosen = menuItem("Elegir y mostrar")
    expect(chosen.getAttribute("aria-checked")).toBe("true")
    expect(chosen.querySelector(".lucide-check")).not.toBeNull()
    expect(chosen.querySelector(".lucide-check")!.closest("span.absolute")).toHaveClass("right-2")
    expect(chosen).toHaveClass("pr-8", "pl-2")
    expect(chosen.querySelector(".lucide-circle")).toBeNull()
  })

  it("en el menú de ajustes de la pregunta, lo marcado lleva el visto a la derecha", async () => {
    await mountForm({ template })
    await chooseInCardMenu("tiene", "Ayuda para el docente")
    await openMenu(card("tiene").querySelector("[data-card-settings-open]"))
    const help = menuItem("Ayuda para el docente")
    expect(help.getAttribute("aria-checked")).toBe("true")
    expect(help.querySelector(".lucide-check")!.closest("span.absolute")).toHaveClass("right-2")
    expect(help).toHaveClass("pr-8", "pl-2")
  })

  it("puede responderla el sistema: se elige el dato y cómo se compara, y cada caso muestra sus preguntas", async () => {
    const variable = (key: string, label: string) => ({ key, label, sample: "" })
    const variables = [variable("horas_practicas", "Horas de prácticas (APE)"), variable("ciclo_asignatura", "Ciclo"), variable("firma_docente", "Firma"), variable("marca_unidad_basica", "Marca")]
    setTemplateGoals([{ key: "horas_practicas", label: "Horas de prácticas (APE)" }])
    const { handle } = await mountForm({ template, variables })
    await choose("tiene", "Elegir y mostrar")
    const control = (name: string) => card("tiene").querySelector<HTMLElement>(`[data-rule-${name}]`)
    const listed = () => [...document.body.querySelectorAll<HTMLElement>('[role="option"]')]
    const chooseIn = async (name: string, label: string): Promise<void> => {
      await openMenu(control(name))
      await openMenu(listed().find((item) => item.textContent === label))
    }
    expect(card("tiene").querySelector("[data-card-rule]")).toBeNull()

    await chooseInCardMenu("tiene", "Responde el sistema")
    expect(card("tiene").querySelector("[data-card-options]")).toBeNull()
    expect([control("data")!.getAttribute("data-slot"), control("kind")!.getAttribute("data-slot")]).toEqual(["select-trigger", "select-trigger"])
    expect([control("data")!.textContent, control("data")!.getAttribute("aria-invalid"), control("kind")!.textContent, (control("value") as HTMLInputElement).value]).toEqual(["Elija un dato", "true", "es diferente de", "0"])
    await openMenu(control("data"))
    expect(listed().map((item) => item.textContent)).toEqual(["Ciclo", "Horas de prácticas (APE)"])
    await openMenu(listed().find((item) => item.textContent === "Horas de prácticas (APE)"))
    expect(control("data")!.textContent).toBe("Horas de prácticas (APE)")
    expect(control("data")!.hasAttribute("aria-invalid")).toBe(false)
    const branch = (name: string) => card("tiene").querySelector<HTMLElement>(`[data-rule-branch="${name}"]`)!
    const tabla = await addTo("o1", "Con prácticas")
    const otra = await addTo("o2", "Sin prácticas")
    expect([branch("si").textContent, branch("no").textContent]).toEqual(["Si se cumpleMuestra «Con prácticas»Agregar pregunta", "Si no se cumpleMuestra «Sin prácticas»Agregar pregunta"])
    expect(nested()).toEqual([tabla, otra])
    expect(handle.current).toBeTruthy()
    expect([tag(tabla), tag(otra)]).toEqual(["Se muestra si: «Horas de prácticas (APE)» es diferente de 0", "Se muestra si: «Horas de prácticas (APE)» es igual a 0"])
    await chooseIn("kind", "es mayor que")
    await typeIn(control("value"), "4")
    expect([tag(tabla), tag(otra)]).toEqual(["Se muestra si: «Horas de prácticas (APE)» es mayor que 4", "Se muestra si: «Horas de prácticas (APE)» no es mayor que 4"])

    await chooseIn("kind", "existe")
    expect(control("value")).toBeNull()
    expect([tag(tabla), tag(otra)]).toEqual(["Se muestra si: «Horas de prácticas (APE)» existe", "Se muestra si: «Horas de prácticas (APE)» no existe"])
    await openMenu(card("tiene").querySelector("[data-card-more]"))
    expect(menuItem("Responde el sistema").getAttribute("aria-checked")).toBe("true")
    expect(menuItem("Obligatoria")).toBeUndefined()
    await pick(menuItem("Responde el sistema"))
    expect(card("tiene").querySelector("[data-card-rule]")).toBeNull()
    expect([...card("tiene").querySelectorAll<HTMLInputElement>("[data-card-options] input")].map((input) => input.value)).toEqual(["Sí", "No"])
    expect(nested()).toEqual([tabla, otra])
  })

  it("con más de dos opciones, al pasar al sistema quedan «Sí» y «No»", async () => {
    const { payload } = await mountForm({ template, variables: [] })
    await choose("tiene", "Elegir y mostrar")
    await pick([...card("tiene").querySelectorAll<HTMLElement>("button")].find((button) => button.textContent!.trim() === "Agregar opción")!)
    await typeIn(card("tiene").querySelectorAll("[data-card-options] input")[2], "Tal vez")
    await chooseInCardMenu("tiene", "Responde el sistema")
    expect(form(payload()).find(({ clave }) => clave === "tiene")).toMatchObject({ ajustes: { opciones: ["Sí", "No"] } })
  })

  it("quitar una opción que muestra preguntas pide confirmar y las nombra; al confirmar dejan de depender de ella, y Ctrl+Z lo deshace", async () => {
    const { payload } = await mountForm({ template: linked })

    await removeOption("Tal vez")
    expect(confirmation()!.textContent).toContain("¿Quitar la opción «Tal vez»?")
    expect(confirmation()!.textContent).toContain("«Desde cuándo» se muestra con esta opción. Dejará de depender de ella. Puede deshacerlo con Ctrl+Z.")
    await pick(buttonIn(confirmation()!, "Cancelar")!)
    expect(options()).toEqual(["Sí", "No", "Tal vez"])
    expect(conditionOf(payload(), "desde")).toEqual({ response: "tiene", options: ["o1", "o3"] })

    await removeOption("Sí")
    expect(confirmation()!.textContent).toContain("«Cuál» y «Desde cuándo» se muestran con esta opción. Dejarán de depender de ella.")
    await pick(buttonIn(confirmation()!, "Quitar opción")!)
    expect(confirmation()).toBeNull()
    expect(options()).toEqual(["No", "Tal vez"])
    expect([conditionOf(payload(), "cual"), conditionOf(payload(), "desde")]).toEqual([undefined, { response: "tiene", options: ["o3"] }])
    expect([tag("cual"), tag("desde")]).toEqual([undefined, "Se muestra si: «Discapacidad» es «Tal vez»"])

    await undoShortcut()
    expect(options()).toEqual(["Sí", "No", "Tal vez"])
    expect([conditionOf(payload(), "cual"), conditionOf(payload(), "desde")]).toEqual([{ response: "tiene", options: ["o1"] }, { response: "tiene", options: ["o1", "o3"] }])
  })

  it("quitar una opción que no muestra preguntas no pide confirmar", async () => {
    const { payload } = await mountForm({ template: linked })
    await removeOption("No")

    expect(confirmation()).toBeNull()
    expect(options()).toEqual(["Sí", "Tal vez"])
    expect([conditionOf(payload(), "cual"), conditionOf(payload(), "desde")]).toEqual([{ response: "tiene", options: ["o1"] }, { response: "tiene", options: ["o1", "o3"] }])
  })

  it("los demás tipos con opciones no muestran esos botones", async () => {
    await mountForm({ template })
    await choose("tiene", "Elegir una")
    expect(card("tiene").querySelector("[data-option-shows]")).toBeNull()
  })
})
