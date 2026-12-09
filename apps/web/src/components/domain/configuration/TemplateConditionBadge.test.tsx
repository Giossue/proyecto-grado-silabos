import { act, render } from "@testing-library/react"
import { useEffect } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { TemplateConditionBadge } from "@/components/domain/configuration/TemplateConditionBadge"
import { body, click, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { conditionSourcesBefore } from "@/components/domain/configuration/templateConditionSources"
import { useTemplateDraft, type TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { createWrapper } from "@/test/render"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
type Field = Template["sections"][number]["fields"][number]
type Condition = { response: string; options: string[] }

const yesNo = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }]
const modes = [{ const: "m1", title: "Presencial" }, { const: "m2", title: "Virtual" }]
const question = (text: string, options: typeof yesNo, attrs: Record<string, unknown>): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }, { type: "response", attrs: { kind: "una", options, value: null, ...attrs } as never }] }] })
const plain = (text: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const lab = (attrs: Record<string, unknown> = {}): Field => ({ id: "f1", key: "laboratorio", label: "Laboratorio", quien_llena: "carrera", content: question("¿Usa laboratorio? ", yesNo, attrs) })
const techniques = (show?: Condition): Field => ({ id: "f2", key: "tecnicas", label: "Técnicas", quien_llena: "carrera", content: plain("Técnicas"), ...(show ? { show_if: show } : {}) })
const mode = (attrs: Record<string, unknown> = {}): Field => ({ id: "f3", key: "modalidad", label: "Modalidad", quien_llena: "carrera", content: question("¿Modalidad? ", modes, attrs) })
const books: Field = { id: "f4", key: "bibliografia", label: "Bibliografía", quien_llena: "carrera", content: plain("Libros") }
const template = (fields: Field[], second: Field[] = []): Template => ({
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [
    { id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields },
    ...(second.length ? [{ id: "s2", key: "dos", title: "Dos", orientation: "portrait" as const, fields: second }] : []),
  ],
})

function Harness({ template: shown, fieldId, sectionId, onDraft }: { template: Template; fieldId: string; sectionId: string; onDraft: (draft: TemplateDraft) => void }) {
  const draft = useTemplateDraft({ template: shown })
  useEffect(() => onDraft(draft))
  return <TemplateConditionBadge fieldId={fieldId} sectionId={sectionId} draft={draft} />
}

const mountBadge = async (shown: Template, fieldId: string, sectionId = "s1") => {
  const ref: { current: TemplateDraft | null } = { current: null }
  const view = render(<Harness template={shown} fieldId={fieldId} sectionId={sectionId} onDraft={(draft) => { ref.current = draft }} />, { wrapper: createWrapper() })
  await settle()
  act(() => ref.current!.start())
  await settle()
  return { draft: () => ref.current!, unmount: view.unmount }
}

const textOf = (element: Element): string => element.textContent?.trim() ?? ""
const badge = (fieldId: string) => body().querySelector<HTMLButtonElement>(`[data-condition-badge="${fieldId}"]`)
const options = (): HTMLElement[] => [...body().querySelectorAll<HTMLElement>('[role="option"]')]
const done = () => body().querySelector<HTMLButtonElement>("[data-condition-done]")
const answer = (key: string) => body().querySelector(`[data-condition-answer="${key}"]`)
const openQuestions = async (): Promise<string[]> => {
  await press(body().querySelector("[data-condition-question]"))
  return options().map(textOf)
}
const chooseQuestion = async (label: string): Promise<void> => {
  await openQuestions()
  await press(options().find((item) => textOf(item) === label))
}
const fieldsOf = (payload: TemplateDraftPayload) => payload.sections.flatMap((section) => section.fields)
const responseIdOf = (payload: TemplateDraftPayload, index: number): string => (fieldsOf(payload)[index]!.content.content![0]!.content![1]!.attrs as { id: string }).id

describe("«Mostrar solo si» como marca de la tarjeta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("solo ofrece las preguntas que están antes de la tarjeta, por su texto y nunca por su código", async () => {
    const first = await mountBadge(template([lab(), techniques(), mode()]), "f2")
    await click(badge("f2"))
    expect(await openQuestions()).toEqual(["Usa laboratorio"])
    first.unmount()

    await mountBadge(template([lab(), techniques(), mode()], [books]), "f4", "s2")
    await click(badge("f4"))
    expect(await openQuestions()).toEqual(["Usa laboratorio", "Modalidad"])
  })

  it("«Listo» sigue activo; si falta la pregunta o la opción lo marca y no guarda", async () => {
    const view = await mountBadge(template([lab(), techniques()]), "f2")
    await click(badge("f2"))
    expect(done()!.disabled).toBe(false)

    await click(done())
    expect(body().textContent).toContain("Elija una pregunta")
    expect(view.draft().sections[0].fields[1].show_if).toBeUndefined()

    await chooseQuestion("Usa laboratorio")
    await click(done())
    expect(body().textContent).toContain("Elija al menos una opción")
    expect(view.draft().sections[0].fields[1].show_if).toBeUndefined()

    await click(answer("o1"))
    await click(done())
    expect(view.draft().sections[0].fields[1].show_if).toMatchObject({ options: ["o1"] })
  })

  it("«Listo» guarda la condición igual que la operación del borrador y la marca la muestra con textos", async () => {
    const direct = await mountBadge(template([lab(), techniques()]), "f2")
    act(() => direct.draft().setFieldCondition("f2", conditionSourcesBefore(direct.draft().sections, "f2")[0]!, ["o1"]))
    await settle()
    const before = direct.draft().payload()
    direct.unmount()

    const { draft } = await mountBadge(template([lab(), techniques()]), "f2")
    await click(badge("f2"))
    await chooseQuestion("Usa laboratorio")
    await click(answer("o1"))
    await click(done())
    const after = draft().payload()

    const id = responseIdOf(after, 0)
    expect(id).toMatch(/^r_[a-z0-9]+$/)
    expect(fieldsOf(after)[1]!.show_if).toEqual({ response: id, options: ["o1"] })
    expect(JSON.stringify(after).replaceAll(id, "ID")).toBe(JSON.stringify(before).replaceAll(responseIdOf(before, 0), "ID"))
    expect(textOf(badge("f2")!)).toBe("Se muestra si: «Usa laboratorio» es «Sí»")
    expect(done()).toBeNull()
  })

  it("«Quitar condición» borra la condición y deja el identificador de la respuesta", async () => {
    const { draft } = await mountBadge(template([lab({ id: "usa_lab" }), techniques({ response: "usa_lab", options: ["o1", "o2"] })]), "f2")
    expect(textOf(badge("f2")!)).toBe("Se muestra si: «Usa laboratorio» es «Sí» o «No»")

    await click(badge("f2"))
    await click(body().querySelector("[data-condition-remove]"))

    expect(fieldsOf(draft().payload())[1]).not.toHaveProperty("show_if")
    expect(responseIdOf(draft().payload(), 0)).toBe("usa_lab")
    expect(textOf(badge("f2")!)).toBe("Mostrar solo si…")
  })

  it("sin preguntas antes, «Mostrar solo si…» queda desactivado y dice por qué", async () => {
    await mountBadge(template([lab(), techniques()]), "f1")

    const action = badge("f1")!
    expect(textOf(action)).toBe("Mostrar solo si…")
    expect(action.disabled).toBe(true)
    const reason = body().querySelector(`#${CSS.escape(action.getAttribute("aria-describedby") ?? "")}`)
    expect(reason?.textContent).toBe("Antes de esta no hay preguntas con opciones")
  })

  it("si al reordenar la pregunta queda después, la marca avisa y su ventanita deja elegir otra", async () => {
    const { draft } = await mountBadge(template([mode({ id: "modo" }), lab({ id: "usa_lab" }), techniques({ response: "usa_lab", options: ["o1"] })]), "f2")
    expect(textOf(badge("f2")!)).toBe("Se muestra si: «Usa laboratorio» es «Sí»")

    act(() => draft().moveFieldTo("f1", "s1", 3))
    await settle()
    expect(textOf(badge("f2")!)).toBe("La pregunta de la condición ya no está antes de esta")

    await click(badge("f2"))
    expect(body().querySelector("[data-condition-warning]")?.textContent).toContain("La pregunta de la condición ya no está antes de esta")
    expect(body().querySelector("[data-condition-remove]")).not.toBeNull()
    await chooseQuestion("Modalidad")
    await click(answer("m2"))
    await click(done())

    expect(fieldsOf(draft().payload()).find((field) => field.key === "tecnicas")!.show_if).toEqual({ response: "modo", options: ["m2"] })
    expect(textOf(badge("f2")!)).toBe("Se muestra si: «Modalidad» es «Virtual»")
  })

  it("si la revisión del borrador marca la condición, la marca muestra ese aviso", async () => {
    const message = "La condición «Mostrar solo si» usa una opción que la respuesta ya no tiene. Elija otra opción o quite la condición."
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [{ path: "sections.0.fields.1.show_if", message, blocking: true }] })
    const { draft } = await mountBadge(template([lab({ id: "usa_lab" }), techniques({ response: "usa_lab", options: ["o9"] })]), "f2")

    await act(() => draft().check())
    await settle()

    expect(textOf(badge("f2")!)).toBe(message)
    expect(badge("f2")!.hasAttribute("data-condition-stale")).toBe(true)
  })
})
