import { describe, expect, it } from "vitest"
import type { TemplateField } from "@/api/template"
import { documentFromSections, documentVariablesFor, fromEditorDocument, isEmptyDocument, toEditorDocument } from "@/components/domain/configuration/templateDocumentJson"
import { templateDocumentSchema, validateDocument, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const saved: DocumentNode = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Docente: " }, { type: "variable", attrs: { origen: "sistema", clave: "nombre_docente" } }, { type: "variable", attrs: { origen: "formulario", clave: "descripcion" } }] }],
}
const form: TemplateForm = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [{ clave: "descripcion", nombre: "Descripción", tipo: "parrafo", obligatoria: true, ia_puede_leer: false }] }] }
const answer = (kind: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "r", kind, options: [], value: null } as never }] }] })
const field = (key: string, label: string, content: DocumentNode, extra: Partial<TemplateField> = {}): TemplateField => ({ id: `f-${key}`, key, label, quien_llena: "carrera", content, ...extra })

describe("documento del constructor", () => {
  it("en el editor cada variable lleva su origen y su clave juntos, y al guardar vuelven a separarse", () => {
    const editor = toEditorDocument(saved)

    expect(editor.content![0]!.content![1]).toEqual({ type: "variable", attrs: { id: "sistema:nombre_docente" } })
    expect(editor.content![0]!.content![2]).toEqual({ type: "variable", attrs: { id: "formulario:descripcion" } })
    expect(fromEditorDocument(editor)).toEqual(saved)
  })

  it("al guardar quita el nombre visible de la variable y conserva su estilo de lista", () => {
    const editor: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "variable", attrs: { id: "sistema:prerrequisitos", label: "Prerrequisitos", listStyle: "bullet" } }] }] }

    expect(fromEditorDocument(editor).content![0]!.content![0]).toEqual({ type: "variable", attrs: { origen: "sistema", clave: "prerrequisitos", listStyle: "bullet" } })
  })

  it("ofrece al editor las preguntas del formulario y los datos del sistema, sin que una clave igual los confunda", () => {
    const variables = documentVariablesFor(form, [{ key: "descripcion", label: "Descripción del sistema", sample: "" }])

    expect(variables.map((variable) => [variable.key, variable.label])).toEqual([
      ["formulario:descripcion", "Descripción"],
      ["sistema:descripcion", "Descripción del sistema"],
    ])
  })

  it("un documento con solo párrafos vacíos cuenta como vacío", () => {
    expect(isEmptyDocument({ type: "doc", content: [{ type: "paragraph" }] })).toBe(true)
    expect(isEmptyDocument({ type: "doc", content: [] })).toBe(true)
    expect(isEmptyDocument(saved)).toBe(false)
  })

  it("arma la hoja inicial con la plantilla actual: título de cada sección, nombre de cada pregunta y su variable, y el texto fijo tal cual", () => {
    const fixed: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Texto institucional" }] }] }
    const sections = [
      { key: "datos", title: "Datos", fields: [field("descripcion", "Descripción", answer("texto")), field("aviso", "Aviso", fixed, { quien_llena: "institucional", label_in_document: false })] },
    ]

    const doc = documentFromSections(sections, form)

    expect(doc).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Datos", marks: [{ type: "bold" }] }] },
        { type: "paragraph", content: [{ type: "text", text: "Descripción", marks: [{ type: "bold" }] }] },
        { type: "paragraph", content: [{ type: "variable", attrs: { origen: "formulario", clave: "descripcion" } }] },
        { type: "paragraph", content: [{ type: "text", text: "Texto institucional" }] },
      ],
    })
    expect(templateDocumentSchema.safeParse(doc).success).toBe(true)
    expect(validateDocument(doc, form, [])).toEqual([])
  })

  it("en la hoja inicial no pone variables de preguntas que el formulario todavía no tiene", () => {
    const sections = [{ key: "plan", title: "Planificación", fields: [field("unidades", "Unidades", { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades" } }] })] }]

    const doc = documentFromSections(sections, form)

    expect(JSON.stringify(doc)).not.toContain("unidades\"")
    expect(validateDocument(doc, form, [])).toEqual([])
  })
})
