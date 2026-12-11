import { fireEvent, render } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import type { SyllabusField } from "@/api/syllabi"
import { QuestionAnswer } from "@/components/domain/syllabus/QuestionAnswer"
import { answerOf } from "@/lib/questionAnswers"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

const document = (...content: DocumentNode[]): DocumentNode => ({ type: "doc", content: [content.length ? { type: "paragraph", content } : { type: "paragraph" }] })
const text = (value: string): DocumentNode => document({ type: "text", text: value })
const response = (kind: string, attrs: Record<string, unknown> = {}): DocumentNode => ({ type: "response", attrs: { kind, options: [], value: null, ...attrs } as never })
const field = (template: DocumentNode | null, value: DocumentNode | null = null): SyllabusField => ({ id: "objetivo", key: "objetivo", label: "Objetivo", quien_llena: "docente", teacher_editable: true, required: true, ...(template ? { template } : {}), value })

const show = async (question: SyllabusField) => {
  const onValueChange = vi.fn()
  const { container } = render(<QuestionAnswer id="input-objetivo" field={question} label="Objetivo" onValueChange={onValueChange} />)
  await flush()
  return { container, answered: (): unknown => answerOf({ ...question, value: onValueChange.mock.lastCall![0] as DocumentNode }) }
}

it("una respuesta corta se escribe en una línea y se guarda como texto", async () => {
  const { container, answered } = await show(field(document(response("texto", { singleLine: true })), document(response("texto", { singleLine: true, value: "Antes" }))))
  const input = container.querySelector<HTMLInputElement>("input")!
  expect(input.value).toBe("Antes")
  fireEvent.change(input, { target: { value: "Después" } })
  expect(answered()).toBe("Después")
})

it("la respuesta conserva los ajustes de hoy de la pregunta, no los que tenía al responderse", async () => {
  const options = [{ const: "Sí", title: "Sí" }, { const: "No", title: "No" }]
  const { container } = await show(field(document(response("una", { options })), document(response("una", { options: options.slice(0, 1), value: "Sí" }))))
  expect(container.querySelector('[role="combobox"]')!.textContent).toBe("Sí")
  expect(container.querySelector("[data-response-dropdown]")).not.toBeNull()
})

it("un párrafo, obligatorio u opcional, se escribe con formato", async () => {
  for (const template of [document(), document(response("texto", { required: false, format: true }))]) {
    const { container } = await show(field(template, text("Analizar redes")))
    expect(container.querySelector('[contenteditable="true"]')!.textContent).toBe("Analizar redes")
    container.remove()
  }
})

it("una parte que no se responde solo se lee", async () => {
  const { container } = await show(field(null, text("Texto de una revisión anterior")))
  expect(container.textContent).toBe("Texto de una revisión anterior")
  expect(container.querySelector("input, textarea, [contenteditable]")).toBeNull()
})

it("una respuesta vacía no se guarda como contestada", () => {
  expect(answerOf(field(document(), text("  ")))).toBeNull()
  expect(answerOf(field(document(), text("Analizar")))).toEqual(text("Analizar"))
  expect(answerOf(field(document(response("texto", { singleLine: true })), document(response("texto", { singleLine: true, value: " " }))))).toBeNull()
  expect(answerOf(field(document(response("lista")), document(response("lista", { value: [] }))))).toBeNull()
  expect(answerOf(field(document(response("numero")), document(response("numero", { value: 0 }))))).toBe(0)
  expect(answerOf(field(document(response("una"))))).toBeNull()
})
