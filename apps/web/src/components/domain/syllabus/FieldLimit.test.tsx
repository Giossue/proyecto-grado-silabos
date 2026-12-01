import { fireEvent, render } from "@testing-library/react"
import { createRef } from "react"
import { describe, expect, it, vi } from "vitest"
import type { SyllabusDetail } from "@/api/syllabi"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { FreeTextEditor, type FreeTextEditorHandle } from "@/components/domain/syllabus/FreeTextEditor"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

type Section = SyllabusDetail["sections"][number]
const doc = (...lines: string[]): DocumentNode => ({ type: "doc", content: lines.map((line) => (line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" })) })
const blank = doc("")
const answer = (value: string, attrs: Record<string, unknown> = {}): DocumentNode => ({ type: "doc", content: [
  { type: "paragraph", content: [{ type: "text", text: "Detalle: " }, { type: "response", attrs: { kind: "texto", options: [], value: value as never, ...attrs } }] },
  { type: "paragraph" },
] })
const withOldLimit = (value: DocumentNode, limit: number): Section[] => [{
  id: "s1", key: "uno", title: "Uno", description: null, orientation: "portrait",
  fields: [{ id: "f1", key: "descripcion", label: "Descripción", quien_llena: "carrera", teacher_editable: true, required: true, template: blank, value, ...({ max_length: limit } as object) }],
}]

describe("Sin límite de caracteres configurable para el docente", () => {
  it("un límite guardado en una plantilla antigua no muestra contador ni marca el campo", async () => {
    const { container } = render(<SyllabusTeacherForm sections={withOldLimit(doc("Hola mundo", "Hola mundo", "más"), 5)} />)
    await flush()
    expect(container.querySelector("[data-field-counter]")).toBeNull()
    expect(container.textContent).not.toContain("Supera el límite")
    expect(container.querySelector("#field-f1")!.getAttribute("data-invalid")).not.toBe("true")
  })

  it("el editor de texto libre acepta todo lo que se escribe", async () => {
    const handle = createRef<FreeTextEditorHandle>()
    render(<FreeTextEditor ref={handle} id="libre" label="Contenido" value={doc("Hola")} onValueChange={vi.fn()} />)
    await flush()
    const editor = handle.current!.editor!
    editor.chain().focus("end").insertContent(" mundo, un texto largo").run()
    expect(editor.getText()).toBe("Hola mundo, un texto largo")
  })

  it("en un campo con espacios, el espacio «Texto libre» admite hasta 3000 caracteres aunque guarde un límite antiguo", async () => {
    const template = answer("", { maxLength: 5 })
    const onValueChange = vi.fn()
    const { container } = render(<FieldResponseEditor id="campo" label="Métodos" template={template} value={answer("Química", { maxLength: 5 })} onValueChange={onValueChange} />)
    await flush()
    const [response, slot] = [...container.querySelectorAll("textarea")]
    expect(response!.getAttribute("maxlength")).toBe("3000")
    expect(slot!.getAttribute("maxlength")).toBeNull()

    fireEvent.change(response!, { target: { value: "Química orgánica" } })
    const last = onValueChange.mock.calls.at(-1)![0] as DocumentNode
    expect((last.content![0]!.content![1]!.attrs as { value: string }).value).toBe("Química orgánica")
  })
})
