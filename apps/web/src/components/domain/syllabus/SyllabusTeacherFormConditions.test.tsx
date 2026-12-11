import { render } from "@testing-library/react"
import { expect, it } from "vitest"
import type { SyllabusDetail } from "@/api/syllabi"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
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
