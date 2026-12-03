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
    const sectionTitle = container.querySelector("section.teacher-form h2")!
    expect(sectionTitle.textContent).toBe("Identificación")
    expect(sectionTitle).toHaveClass("uppercase")
  })

  it("en correquisitos no hay aviso fijo: el docente ve escrito el texto que trae la plantilla", async () => {
    const ninguno: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ninguno" }] }] }
    const fields = sections("correquisitos_asignatura", "Correquisitos")
    fields[0]!.fields[0] = { ...fields[0]!.fields[0]!, template: ninguno, value: ninguno, teacher_edits: true }
    const { container } = render(<SyllabusTeacherForm sections={fields} />)
    await flush()
    const field = container.querySelector('[data-field-key="correquisitos_asignatura"]')!
    expect(field.textContent).not.toContain(NOTICE)
    expect(field.querySelector(".free-text-editor__content")!.textContent).toBe("Ninguno")
  })

  it("muestra la ayuda de la plantilla bajo el nombre del campo y la enlaza con el editor", async () => {
    const ninguno: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ninguno" }] }] }
    const fields = sections("correquisitos_asignatura", "Correquisitos")
    fields[0]!.fields[0] = { ...fields[0]!.fields[0]!, template: ninguno, value: ninguno, teacher_edits: true, help: NOTICE }
    const { container } = render(<SyllabusTeacherForm sections={fields} />)
    await flush()
    const field = container.querySelector('[data-field-key="correquisitos_asignatura"]')!
    const help = field.querySelector("[data-field-help]")!
    expect(help.textContent).toBe(NOTICE)
    expect(help).toHaveClass("text-sm", "text-muted-foreground")
    expect(field.querySelector("h3")!.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const editor = field.querySelector(".free-text-editor__content")!
    expect(editor.textContent).toBe("Ninguno")
    expect(editor.getAttribute("aria-describedby")).toBe(help.id)
  })

  it("sin ayuda en la plantilla no agrega texto ni descripción al campo", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Formación")} />)
    await flush()
    const field = container.querySelector('[data-field-key="formacion_docente"]')!
    expect(field.querySelector("[data-field-help]")).toBeNull()
    expect(field.querySelector(".free-text-editor__content")!.hasAttribute("aria-describedby")).toBe(false)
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

  it("la pestaña de la sección abierta apunta a su panel, que está en la página", async () => {
    const two: Section[] = [
      sections("formacion_docente", "Formación")[0]!,
      { ...sections("correquisitos_asignatura", "Correquisitos")[0]!, id: "s2", key: "requisitos", title: "Requisitos", fields: [{ ...sections("correquisitos_asignatura", "Correquisitos")[0]!.fields[0]!, id: "f2" }] },
    ]
    const { container } = render(<SyllabusTeacherForm sections={two} />)
    await flush()
    const tabs = [...container.querySelectorAll<HTMLElement>('[role="tab"]')]
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false"])
    const panel = document.getElementById(tabs[0]!.getAttribute("aria-controls") ?? "")
    expect(panel).not.toBeNull()
    expect(panel!.getAttribute("role")).toBe("tabpanel")
    expect(panel!.getAttribute("aria-labelledby")).toBe(tabs[0]!.id)
    expect(panel!.querySelector("h2")!.textContent).toBe("Identificación")
    expect(tabs[1]!.hasAttribute("aria-controls")).toBe(false)
  })

  it("con una sola sección no hay pestañas ni panel de pestaña", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Formación")} />)
    await flush()
    expect(container.querySelector('[role="tab"]')).toBeNull()
    expect(container.querySelector('[role="tabpanel"]')).toBeNull()
  })
})
