import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, click, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, chooseInCardMenu, mountForm, openMenu, pick, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { setAfterApproval, setTemplateGoals } from "@/lib/templateGoals"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
type Field = Template["sections"][number]["fields"][number]

const choices = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }, { const: "o3", title: "Tal vez" }]
const asks = (options = choices): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", id: "practicas", options, value: null } as never }] }] })
const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
const field = (id: string, label: string, rest: Partial<Field> = {}): Field => ({ id, key: id, label, quien_llena: "carrera", content: plain, ...rest })
const templateWith = (...fields: Field[]): Template => ({ id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" }, sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields }] })
const variables = [{ key: "horas_practicas", label: "Horas de prácticas (APE)", sample: "16" }, { key: "ciclo_asignatura", label: "Ciclo", sample: "Séptimo" }]
const conditionOf = (payload: TemplateDraftPayload, key: string) => payload.sections[0]!.fields.find((item) => item.key === key)!.show_if
const confirmation = (): HTMLElement | null => body().querySelector<HTMLElement>('[role="alertdialog"]')
const control = (name: string) => card("practicas").querySelector<HTMLElement>(`[data-rule-${name}]`)
const listed = () => [...body().querySelectorAll<HTMLElement>('[role="option"]')]
const chooseIn = async (name: string, label: string): Promise<void> => {
  await openMenu(control(name))
  await openMenu(listed().find((item) => item.textContent === label))
}
const problems = (): Array<string | null> => [...card("practicas").querySelectorAll("[data-problem]")].map((item) => item.textContent)
const save = () => click(buttonIn(body().querySelector<HTMLElement>("[data-form-topbar]")!, "Guardar"))

describe("«Responde el sistema»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateGoals([{ key: "horas_practicas", label: "Horas de prácticas (APE)" }])
  })
  afterEach(() => {
    setTemplateGoals([])
    vi.useRealTimers()
  })

  it("encenderlo cuando quita una opción que muestra preguntas pide confirmar; al confirmar dejan de depender de ella, y Ctrl+Z lo deshace", async () => {
    const shown = (id: string, label: string, option: string) => field(id, label, { show_if: { response: "practicas", options: [option] } })
    const { payload } = await mountForm({ template: templateWith(field("practicas", "Prácticas", { content: asks() }), shown("cual", "Cuál", "o1"), shown("quizas", "Quizás", "o3")), variables })

    await chooseInCardMenu("practicas", "Responde el sistema")
    expect(confirmation()!.textContent).toContain("¿Responde el sistema?")
    expect(confirmation()!.textContent).toContain("Quedan solo dos casos: se cumple o no se cumple. «Quizás» se muestra con una opción que se quitará y dejará de depender de ella. Puede deshacerlo con Ctrl+Z.")
    await pick(buttonIn(confirmation()!, "Cancelar")!)
    expect(card("practicas").querySelector("[data-card-rule]")).toBeNull()
    expect(conditionOf(payload(), "quizas")).toEqual({ response: "practicas", options: ["o3"] })

    await chooseInCardMenu("practicas", "Responde el sistema")
    await pick(buttonIn(confirmation()!, "Responde el sistema")!)
    expect(card("practicas").querySelector("[data-card-rule]")).not.toBeNull()
    expect([conditionOf(payload(), "cual"), conditionOf(payload(), "quizas")]).toEqual([{ response: "practicas", options: ["o1"] }, undefined])

    await undoShortcut()
    expect(card("practicas").querySelector("[data-card-rule]")).toBeNull()
    expect([...card("practicas").querySelectorAll<HTMLInputElement>("[data-card-options] input")].map((input) => input.value)).toEqual(["Sí", "No", "Tal vez"])
    expect(conditionOf(payload(), "quizas")).toEqual({ response: "practicas", options: ["o3"] })
  })

  it("sus errores se marcan en la tarjeta antes de guardar, y no dejan guardar", async () => {
    await mountForm({ template: templateWith(field("practicas", "Prácticas", { content: asks(choices.slice(0, 2)) })), variables })
    await chooseInCardMenu("practicas", "Responde el sistema")
    expect(confirmation()).toBeNull()
    expect(problems()).toEqual(["Elija el dato del sistema"])
    await save()
    expect(body().querySelector('[role="alert"]')?.textContent).toContain("Elija el dato del sistema")
    expect(templateApi.getTemplateFormImpact).not.toHaveBeenCalled()

    await chooseIn("data", "Horas de prácticas (APE)")
    await typeIn(control("value"), "")
    expect(problems()).toEqual(["Escriba con qué se compara el dato"])
    await chooseIn("kind", "es mayor que")
    await typeIn(control("value"), "diez")
    expect(problems()).toEqual(["Escriba un número para comparar el dato"])
    await typeIn(control("value"), "10")
    expect(problems()).toEqual([])
  })

  it("«es mayor que» y «es menor que» se ofrecen solo con datos numéricos", async () => {
    await mountForm({ template: templateWith(field("practicas", "Prácticas", { content: asks(choices.slice(0, 2)) })), variables })
    await chooseInCardMenu("practicas", "Responde el sistema")
    const comparisons = async (): Promise<Array<string | null>> => {
      await openMenu(control("kind"))
      const shown = listed().map((item) => item.textContent)
      await openMenu(listed().find((item) => item.textContent === "es diferente de"))
      return shown
    }

    await chooseIn("data", "Ciclo")
    expect(await comparisons()).toEqual(["existe", "es diferente de", "es igual a"])
    await chooseIn("data", "Horas de prácticas (APE)")
    expect(await comparisons()).toEqual(["existe", "es diferente de", "es igual a", "es mayor que", "es menor que"])

    await chooseIn("kind", "es mayor que")
    await chooseIn("data", "Ciclo")
    expect(control("kind")!.textContent).toBe("es mayor que")
    expect(problems()).toEqual(["«es mayor que» solo sirve con datos numéricos"])
  })

  it("no ofrece los datos que se conocen solo al aprobar el sílabo", async () => {
    setAfterApproval(["fecha_entrega"])
    await mountForm({ template: templateWith(field("practicas", "Prácticas", { content: asks(choices.slice(0, 2)) })), variables: [...variables, { key: "fecha_entrega", label: "Fecha de entrega", sample: "" }] })
    await chooseInCardMenu("practicas", "Responde el sistema")
    await openMenu(control("data"))
    expect(listed().map((item) => item.textContent)).toEqual(["Ciclo", "Horas de prácticas (APE)"])
    setAfterApproval([])
  })
})
