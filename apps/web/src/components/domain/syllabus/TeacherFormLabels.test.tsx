import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import type { SyllabusDetail } from "@/api/syllabi"
import { FreeTextEditor } from "@/components/domain/syllabus/FreeTextEditor"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { Textarea } from "@/components/ui/textarea"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

type Section = SyllabusDetail["sections"][number]
const blank: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
const sections = (key: string, label: string): Section[] => [{
  id: "s1", key: "identificacion", title: "Identificación", description: null, orientation: "portrait",
  fields: [{ id: "f1", key, label, quien_llena: "docente", teacher_editable: true, required: true, template: blank, value: blank }],
}]
const NOTICE = "Si la asignatura no tiene correquisitos, escriba «Ninguno»."

describe("Formulario del docente", () => {
  it("muestra el título y las etiquetas de cada campo en mayúsculas sin cambiar su nombre accesible", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Formación y experiencia académica-investigativa")} />)
    await flush()
    const title = container.querySelector('[data-field-key="formacion_docente"] h3 span')!
    expect(title.textContent).toBe("Formación y experiencia académica-investigativa")
    expect(title).toHaveClass("uppercase")
    expect(container.querySelector("section.teacher-form")).toHaveClass("[&_[data-slot=field-label]]:uppercase")
  })

  it("en correquisitos avisa que se escriba «Ninguno» si la asignatura no tiene", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("correquisitos_asignatura", "Correquisitos")} />)
    await flush()
    expect(container.querySelector('[data-field-key="correquisitos_asignatura"]')!.textContent).toContain(NOTICE)
  })

  it("los demás campos no muestran ese aviso", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Formación")} />)
    await flush()
    expect(container.textContent).not.toContain(NOTICE)
  })

  it("revisa la ortografía en español en el editor y en las casillas de texto", async () => {
    const { container } = render(<FreeTextEditor id="libre" label="Contenido" value={blank} />)
    await flush()
    const editor = container.querySelector("#libre")!
    expect(editor.getAttribute("spellcheck")).toBe("true")
    expect(editor.getAttribute("lang")).toBe("es")

    const { getByRole } = render(<Textarea aria-label="Notas" />)
    expect(getByRole("textbox", { name: "Notas" }).getAttribute("spellcheck")).toBe("true")
    expect(getByRole("textbox", { name: "Notas" }).getAttribute("lang")).toBe("es")
  })
})
