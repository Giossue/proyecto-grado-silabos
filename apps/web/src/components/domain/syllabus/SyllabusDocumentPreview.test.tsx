import { render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import type { DocumentPresentation, SyllabusDetail } from "@/api/syllabi"
import type { TemplateAppearance } from "@/api/template"
import { SyllabusDocumentPreview } from "@/components/domain/syllabus/SyllabusDocumentPreview"
import { flush } from "@/test/render"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const appearance = { margin_cm: 2.5, title_font_size: 16, section_font_size: 12, body_font_size: 10 } as unknown as TemplateAppearance
const presentation: DocumentPresentation = { appearance, title: "PROGRAMA DE ASIGNATURA (SÍLABO)", logos: { institution: "/ueb.png", faculty: "/facultad.png" } }
const sections = [
  { id: "s1", key: "descripcion", title: "2. Descripción", description: null, orientation: "portrait", fields: [
    { id: "f1", key: "descripcion", label: "Descripción", quien_llena: "docente", value: paragraph("Texto del docente"), required: true, teacher_editable: true },
    { id: "f2", key: "vacio", label: "Pendiente", quien_llena: "docente", value: null, required: true, teacher_editable: true },
  ] },
  { id: "s2", key: "unidades", title: "6. Planificación", description: null, orientation: "landscape", fields: [
    { id: "f3", key: "perfil", label: "", quien_llena: "coordinacion", value: null, document: paragraph("Dato de la carrera"), required: false, teacher_editable: false },
  ] },
] as unknown as SyllabusDetail["sections"]

describe("SyllabusDocumentPreview", () => {
  afterEach(() => { document.body.innerHTML = "" })

  it("muestra el documento en hojas con el título, las secciones y lo escrito, con el diseño de la plantilla", async () => {
    const { container, unmount } = render(<SyllabusDocumentPreview presentation={presentation} sections={sections} />)
    await flush()

    const sheets = [...container.querySelectorAll("[data-sheet]")]
    expect(sheets).toHaveLength(2)
    expect(sheets[1]).toHaveClass("template-sheet--landscape")
    expect(sheets[0]!.getAttribute("style")).toContain("--document-margin: 2.5cm")
    expect(sheets[0]!.getAttribute("style")).toContain("--document-body-size: 10pt")
    expect(container.textContent).toContain("PROGRAMA DE ASIGNATURA (SÍLABO)")
    expect(container.textContent).toContain("2. Descripción")
    expect(container.textContent).toContain("Texto del docente")
    expect(container.textContent).toContain("Sin completar")
    expect(container.textContent).toContain("Dato de la carrera")
    expect(container.querySelectorAll("img")).toHaveLength(2)

    unmount()
  })

  it("una firma sin firmar es solo su espacio: no imprime texto ni «Sin completar»", async () => {
    const blank = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "\n\n\n\n" }] }] }
    const signed = [{ id: "s3", key: "firma_biblioteca", title: "11. Bibliografía", description: null, orientation: "portrait", fields: [
      { id: "f9", key: "verificacion_bibliografia", label: "", quien_llena: "institucional", value: blank, document: blank, required: false, teacher_editable: false },
    ] }] as unknown as SyllabusDetail["sections"]
    const { container, unmount } = render(<SyllabusDocumentPreview presentation={presentation} sections={signed} />)
    await flush()

    const field = container.querySelector('[data-field="f9"]')!
    expect(field.textContent).not.toContain("Sin completar")
    expect(field.textContent).not.toMatch(/Firma de/)
    expect(field.querySelector(".free-text-content")).not.toBeNull()

    unmount()
  })

  it("muestra el nombre del campo aunque sea idéntico al título de la sección o los datos guardados lo marquen como oculto", async () => {
    const same = [{ ...sections[0]!, title: "Descripción", fields: [{ ...sections[0]!.fields[0]!, label_in_document: false }, sections[0]!.fields[1]!] }] as unknown as SyllabusDetail["sections"]
    const { container, unmount } = render(<SyllabusDocumentPreview presentation={presentation} sections={same} />)
    await flush()

    expect(container.querySelector('[data-field="f1"] [data-field-label]')?.textContent).toBe("Descripción")
    expect(container.textContent).toContain("Texto del docente")
    expect(container.querySelector('[data-field="f2"] [data-field-label]')?.textContent).toBe("Pendiente")
    expect(container.querySelector('[data-field="f3"] [data-field-label]')).toBeNull()

    unmount()
  })

  it("justifica el contenido cuando la plantilla lo pide, sin tocar lo centrado ni las tablas", async () => {
    const document = { ...(definition.document as unknown as NonNullable<DocumentPresentation["document"]>), body: { alignment: "justify" } }
    const content = { type: "doc", content: [
      { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Texto largo" }] },
      { type: "paragraph", attrs: { textAlign: "center" }, content: [{ type: "text", text: "Centrado" }] },
      { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Celda" }] }] }] }] },
    ] }
    const justified = [{ ...sections[0]!, fields: [{ ...sections[0]!.fields[0]!, value: content }] }] as unknown as SyllabusDetail["sections"]
    const { container, unmount } = render(<SyllabusDocumentPreview presentation={{ ...presentation, document }} sections={justified} />)
    await flush()

    const body = container.querySelector<HTMLElement>('[data-field="f1"] [data-field-body]')!
    expect(body.style.textAlign).toBe("justify")
    const paragraphs = [...body.querySelectorAll("p")]
    expect(paragraphs.find((item) => item.textContent === "Texto largo")!.style.textAlign).toBe("")
    expect(paragraphs.find((item) => item.textContent === "Centrado")!.style.textAlign).toBe("center")
    expect(body.querySelector("table")!.style.textAlign).toBe("left")

    unmount()
  })

  it("no dibuja la formación del docente como bloque propio: ya va en la tabla de identificación", async () => {
    const withFormation = [{ ...sections[0]!, fields: [...sections[0]!.fields, { id: "f9", key: "formacion_docente", label: "Formación y experiencia académica-investigativa", quien_llena: "carrera", value: paragraph("Magíster en Redes"), required: true, teacher_editable: true }] }] as unknown as SyllabusDetail["sections"]
    const { container, unmount } = render(<SyllabusDocumentPreview presentation={presentation} sections={withFormation} />)
    await flush()

    expect(container.querySelector('[data-field="f9"]')).toBeNull()
    expect(container.textContent).not.toContain("Formación y experiencia académica-investigativa")
    expect(container.textContent).not.toContain("Magíster en Redes")
    expect(container.querySelector('[data-field="f1"]')).toBeTruthy()

    unmount()
  })

  it("tampoco dibuja como bloque propio el campus ni los correquisitos que escribe el docente", async () => {
    const written = [{ ...sections[0]!, fields: [...sections[0]!.fields,
      { id: "f7", key: "nombre_campus", label: "Campus universitario", quien_llena: "carrera", value: paragraph("Guaranda"), required: true, teacher_editable: true },
      { id: "f8", key: "correquisitos_asignatura", label: "Correquisitos", quien_llena: "carrera", value: paragraph("SW-P7-040"), required: true, teacher_editable: true },
    ] }] as unknown as SyllabusDetail["sections"]
    const { container, unmount } = render(<SyllabusDocumentPreview presentation={presentation} sections={written} />)
    await flush()

    expect(container.querySelector('[data-field="f7"]')).toBeNull()
    expect(container.querySelector('[data-field="f8"]')).toBeNull()
    expect(container.textContent).not.toContain("Guaranda")
    expect(container.textContent).not.toContain("SW-P7-040")
    expect(container.querySelector('[data-field="f1"]')).toBeTruthy()

    unmount()
  })
})
