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
  it("muestra los títulos y las etiquetas tal como se escribieron, sin pasarlos a mayúsculas", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Formación y experiencia académica-investigativa")} />)
    await flush()
    const title = container.querySelector('[data-field-key="formacion_docente"] h3 span')!
    expect(title.textContent).toBe("Formación y experiencia académica-investigativa")
    const sectionTitle = container.querySelector("section.teacher-form h2")!
    expect(sectionTitle.textContent).toBe("Identificación")
    expect(container.querySelector('[class*="uppercase"]')).toBeNull()
  })

  it("el asterisco va pegado a la última palabra: si el nombre ocupa dos renglones, no baja solo a otro", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("herramientas", "7.4 Herramientas pedagógicas")} />)
    await flush()
    const name = container.querySelector('[data-field-key="herramientas"] h3')!
    expect(name.textContent).toBe("7.4 Herramientas pedagógicas\u00a0*")
    expect(name.className).not.toContain("flex")
  })

  it("todos los campos llevan el mismo fondo blanco suave y el mismo borde, también el párrafo con formato", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Formación")} />)
    await flush()
    const form = container.querySelector("section.teacher-form")!
    for (const look of ["[--control:var(--form-field)]", "border-input"]) expect(form.className).toContain(`[data-slot=input],[data-slot=textarea],[data-slot=select-trigger],[data-slot=popover-trigger],.free-text-editor)]:${look}`)
    expect(form.querySelector(".free-text-editor")).toHaveClass("bg-control", "border-input")
  })

  it("muestra el nombre del campo aunque sea idéntico al título de la sección o venga marcado como oculto en datos guardados", async () => {
    const repeated = sections("titulo_repetido", "identificación")
    repeated[0]!.fields.push({ ...repeated[0]!.fields[0]!, id: "f2", key: "oculto_guardado", label: "Conducta", ...({ label_in_document: false } as object) })
    const { container } = render(<SyllabusTeacherForm sections={repeated} />)
    await flush()

    expect(container.querySelector('[data-field-key="titulo_repetido"] h3 span')!.textContent).toBe("identificación")
    expect(container.querySelector('[data-field-key="oculto_guardado"] h3 span')!.textContent).toBe("Conducta")
  })

  it("el ícono de guardado queda junto al nombre del campo", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Identificación")} saveStatus={() => "saved"} />)
    await flush()
    const heading = container.querySelector('[data-field-key="formacion_docente"] h3')!
    expect(heading.parentElement!.querySelector("[data-save-status]")).not.toBeNull()
    expect(container.querySelectorAll("[data-save-status]")).toHaveLength(1)
  })

  it("un campo sin nombre toma el título de la sección, sin encabezado propio, y el asterisco pasa al título de la sección", async () => {
    const unnamed = sections("conducta_etica", "")
    const { container } = render(<SyllabusTeacherForm sections={unnamed} saveStatus={() => "saved"} />)
    await flush()
    const field = container.querySelector('[data-field-key="conducta_etica"]')!
    expect(field.querySelector("h3")).toBeNull()
    expect(field.querySelector('[data-slot="field-label"]')).toHaveClass("sr-only")
    expect(field.querySelector('[data-slot="field-label"]')!.textContent).toContain("Identificación")
    expect(field.querySelector("[data-save-status]")).not.toBeNull()
    expect(container.querySelector("section.teacher-form h2 [data-required-mark]")!.textContent).toBe("*")
  })

  it("con el nombre del campo a la vista, el asterisco sigue junto al nombre y no en el título de la sección", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Formación")} />)
    await flush()
    expect(container.querySelector("section.teacher-form h2 [data-required-mark]")).toBeNull()
    expect(container.querySelector('[data-field-key="formacion_docente"] h3')!.textContent).toContain("*")
  })

  it("un campo que el servidor no exige no lleva asterisco, ni junto a su nombre ni en el título de la sección", async () => {
    const optional = sections("formacion_docente", "Formación")
    optional[0]!.fields[0] = { ...optional[0]!.fields[0]!, required: false }
    optional[0]!.fields.push({ ...optional[0]!.fields[0]!, id: "f2", key: "conducta_etica", label: "Conducta" })
    const { container } = render(<SyllabusTeacherForm sections={optional} />)
    await flush()

    expect(container.querySelector('[data-field-key="formacion_docente"] h3')!.textContent).not.toContain("*")
    expect(container.querySelector("section.teacher-form h2 [data-required-mark]")).toBeNull()
    for (const label of container.querySelectorAll('[data-slot="field-label"]')) expect(label.textContent).not.toContain("(obligatorio)")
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

  it("con un error el editor de texto lleva el borde rojo y lo que hay dentro del campo conserva su color", async () => {
    const [plain] = sections("formacion_docente", "Formación")
    const { container, rerender } = render(<SyllabusTeacherForm sections={[plain!]} errors={() => ["Falta"]} />)
    await flush()
    const editor = (): HTMLElement => container.querySelector<HTMLElement>(".free-text-editor")!
    const box = (): HTMLElement => editor().querySelector<HTMLElement>('[role="textbox"]')!
    expect(editor()).toHaveAttribute("data-invalid", "true")
    expect(box()).toHaveAttribute("aria-invalid", "true")
    expect(document.getElementById(box().getAttribute("aria-describedby")!.split(" ").at(-1)!)).toHaveTextContent("Falta")
    expect(container.querySelector('[data-slot="field"]')!.className).not.toContain("text-destructive-text")

    rerender(<SyllabusTeacherForm sections={[plain!]} />)
    await flush()
    expect(editor()).not.toHaveAttribute("data-invalid")
    expect(box()).not.toHaveAttribute("aria-invalid")
  })

  it("con una sola sección no hay pestañas ni panel de pestaña", async () => {
    const { container } = render(<SyllabusTeacherForm sections={sections("formacion_docente", "Formación")} />)
    await flush()
    expect(container.querySelector('[role="tab"]')).toBeNull()
    expect(container.querySelector('[role="tabpanel"]')).toBeNull()
  })
})
