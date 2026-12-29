import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import { ApiError } from "@/api/client"
import type { TemplateField, TemplatePayload } from "@/api/template"
import { body, click } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, mountForm, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { conditionProblems, problemCount } from "@/components/domain/configuration/templateDraftProblems"
import { emptyDocument } from "@/types/configuration"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
const field = (id: string, label: string) => ({ id, key: id, label, quien_llena: "carrera" as const, content: emptyDocument() })
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [
    { id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [field("f1", "Primero"), field("f2", "Segundo")] },
    { id: "s2", key: "dos", title: "Dos", orientation: "portrait", fields: [field("f3", "Tercero")] },
  ],
}

const mountEditing = () => mountForm({ template })
const rename = () => typeIn(card("f1").querySelector("[data-card-name]"), "Primero nuevo")
const save = () => click(buttonIn(body().querySelector<HTMLElement>("[data-form-topbar]")!, "Guardar"))

describe("Constructor en tarjetas: revisiones antes de guardar", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("al guardar no avisa de los sílabos afectados: guarda directo", async () => {
    await mountEditing()
    await rename()

    await save()

    expect(templateApi.saveTemplateForm).toHaveBeenCalledTimes(1)
    expect(templateApi.saveTemplateForm).toHaveBeenCalledWith("t1", expect.objectContaining({ secciones: expect.arrayContaining([expect.objectContaining({ clave: "uno", preguntas: expect.arrayContaining([expect.objectContaining({ clave: "f1", nombre: "Primero nuevo" })]) })]) }), false, {})
    expect(body().querySelector('[role="dialog"]')).toBeNull()
    expect(body().textContent).not.toContain("Sílabos afectados")
  })

  it("una condición con una opción que ya no existe se marca en la tarjeta y no deja guardar, sin borrarla", async () => {
    const options = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }]
    const choice: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", id: "tiene", options, value: null } as never }] }] }
    const fields = [{ ...field("f1", "Tiene"), content: choice }, { ...field("f2", "Cuál"), show_if: { response: "tiene", options: ["o1"] } }]
    const { payload } = await mountForm({ template: { ...template, sections: [{ ...template.sections[0]!, fields }, template.sections[1]!] } })
    const problems = () => [...card("f2").querySelectorAll("[data-problem]")].map((item) => item.textContent)
    const firstOption = () => card("f1").querySelector("[data-card-options] input")
    const condition = () => payload().sections[0]!.fields[1]!.show_if
    expect(problems()).toEqual([])

    await typeIn(firstOption(), "")
    expect(problems()).toEqual(["La opción de la condición ya no existe"])
    expect(card("f2").querySelector("[data-condition-tag]")!.textContent!.trim()).toBe("La opción de la condición ya no existe")
    expect(card("f2").querySelector("[data-condition-remove]")).not.toBeNull()
    await save()
    expect(body().querySelector('[role="alert"]')?.textContent).toContain("La opción de la condición ya no existe")
    expect(templateApi.saveTemplateForm).not.toHaveBeenCalled()
    expect(condition()).toEqual({ response: "tiene", options: ["o1"] })

    await typeIn(firstOption(), "Sí")
    expect(problems()).toEqual([])
    expect(condition()).toEqual({ response: "tiene", options: ["o1"] })
  })

  it("si el borrador no se puede guardar, muestra el error sin preguntar", async () => {
    vi.mocked(templateApi.saveTemplateForm).mockRejectedValue(new ApiError("Datos inválidos", 422, { "formulario.secciones.0.titulo": ["El título de la sección es obligatorio."] }))
    await mountEditing()
    await rename()

    await save()

    expect(body().querySelector('[role="dialog"]')).toBeNull()
    expect(body().querySelector('[role="alert"]')?.textContent).toContain("El título de la sección es obligatorio")
    expect(templateApi.saveTemplateForm).toHaveBeenCalledTimes(1)
  })
})

describe("conditionProblems", () => {
  it("avisa en la pregunta cuya condición ya no tiene su pregunta antes, y no deja guardar", async () => {
    const choice: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", id: "tiene", options: [{ const: "Sí", title: "Sí" }], value: null } as never }] }] }
    const asks = { ...field("f1", "Tiene"), content: choice }
    const shown = { ...field("f2", "Cuál"), show_if: { response: "tiene", options: ["Sí"] } }
    const sections = (fields: TemplateField[]) => [{ ...template.sections[0]!, fields }]

    expect(conditionProblems(sections([asks, shown]))).toEqual([])
    expect(conditionProblems(sections([shown, asks]))).toEqual([{ target: "field", id: "f2", message: "La pregunta de la condición ya no está antes de esta" }])
    expect(problemCount(1)).toBe("1 problema")
    expect(problemCount(3)).toBe("3 problemas")

    vi.resetAllMocks()
    vi.useFakeTimers()
    await mountForm({ template: { ...template, sections: sections([shown, asks]) } })
    await typeIn(card("f1").querySelector("[data-card-name]"), "Tiene algo")
    await save()
    expect(body().querySelector('[role="alert"]')?.textContent).toContain("La pregunta de la condición ya no está antes de esta")
    expect(templateApi.saveTemplateForm).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})
