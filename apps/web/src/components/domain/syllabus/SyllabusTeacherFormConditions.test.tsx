import { render } from "@testing-library/react"
import { expect, it } from "vitest"
import type { SyllabusDetail } from "@/api/syllabi"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { flush } from "@/test/render"

type Section = SyllabusDetail["sections"][number]
const yesNo = [{ const: "Sí", title: "Sí" }, { const: "No", title: "No" }]
const question = (value: string | null): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: yesNo, value, id: "usa_lab" } }] }] })
const blank: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
const sections = (choice: string | null): Section[] => [{
  id: "metodologia", key: "metodologia", title: "Metodología", description: null, orientation: "portrait",
  fields: [
    { id: "laboratorio", key: "laboratorio", label: "¿Usa laboratorio?", quien_llena: "docente", teacher_editable: true, required: true, template: question(null), value: choice === null ? null : question(choice) },
    { id: "tecnicas", key: "tecnicas", label: "Técnicas", quien_llena: "docente", teacher_editable: true, required: true, template: blank, value: null, show_if: { response: "usa_lab", options: ["Sí"] } },
  ],
}]

it("una pregunta con «Mostrar solo si» aparece al elegir la opción y se vuelve a ocultar al cambiarla", async () => {
  const { container, rerender } = render(<SyllabusTeacherForm sections={sections(null)} />)
  await flush()
  const shown = (): boolean => container.querySelector('[data-field-key="tecnicas"]') !== null
  expect(shown()).toBe(false)

  rerender(<SyllabusTeacherForm sections={sections("Sí")} />)
  await flush()
  expect(shown()).toBe(true)

  rerender(<SyllabusTeacherForm sections={sections("No")} />)
  await flush()
  expect(shown()).toBe(false)
})

it("lo que depende de las horas de prácticas de la malla sale solo, sin preguntarle nada al docente", async () => {
  const shownBy = (test: "mayor" | "igual") => ({ response: "sistema:horas_practicas", options: [], union: "o" as const, rules: [{ response: "sistema:horas_practicas", test, value: "0" }] })
  const field = (key: string, test: "mayor" | "igual") => ({ id: key, key, label: key, quien_llena: "docente", teacher_editable: true, required: true, template: blank, value: null, show_if: shownBy(test) })
  const evaluation = [{ id: "evaluacion", key: "evaluacion", title: "Evaluación", description: null, orientation: "portrait", fields: [field("con_practicas", "mayor"), field("sin_practicas", "igual")] }] as Section[]
  const shownWith = async (hours: string): Promise<string[]> => {
    setTemplateRuntime(definition as never, { horas_practicas: hours })
    const { container, unmount } = render(<SyllabusTeacherForm sections={evaluation} />)
    await flush()
    const keys = [...container.querySelectorAll("[data-field-key]")].map((item) => item.getAttribute("data-field-key")!)
    unmount()
    return keys
  }

  expect(await shownWith("48")).toEqual(["con_practicas"])
  expect(await shownWith("0")).toEqual(["sin_practicas"])
  expect(await shownWith("")).toEqual(["sin_practicas"])
})
