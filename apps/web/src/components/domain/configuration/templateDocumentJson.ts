import type { TemplateField } from "@/api/template"
import type { DocumentNode, TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { formQuestions, VARIABLE_NODE, type TemplateForm } from "@silabos/shared/schemas/templateForm"

const SEPARATOR = ":"
const FORM = "formulario"
const SYSTEM = "sistema"
const FOREIGN_NODES = new Set(["documentBlock", "response"])

type SourceField = Pick<TemplateField, "key" | "label" | "quien_llena" | "content" | "label_in_document">
type SourceSection = { title: string; fields: SourceField[] }

const mapNodes = (node: DocumentNode, change: (node: DocumentNode) => DocumentNode): DocumentNode => {
  const changed = change(node)
  return changed.content ? { ...changed, content: changed.content.map((child) => mapNodes(child, change)) } : changed
}

const hasNode = (node: DocumentNode, types: Set<string>): boolean => types.has(node.type) || (node.content ?? []).some((child) => hasNode(child, types))

export const toEditorDocument = (doc: DocumentNode): DocumentNode =>
  mapNodes(doc, (node) => {
    if (node.type !== VARIABLE_NODE) return node
    const { origen, clave, ...rest } = node.attrs ?? {}
    return { ...node, attrs: { id: `${String(origen)}${SEPARATOR}${String(clave)}`, ...rest } }
  })

export const fromEditorDocument = (doc: DocumentNode): DocumentNode =>
  mapNodes(doc, (node) => {
    if (node.type !== VARIABLE_NODE) return node
    const { id, listStyle, ...attrs } = node.attrs ?? {}
    const rest = Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== "label"))
    const text = String(id ?? "")
    const cut = text.indexOf(SEPARATOR)
    const origen = cut > 0 ? text.slice(0, cut) : SYSTEM
    const clave = cut > 0 ? text.slice(cut + 1) : text
    return { ...node, attrs: { ...rest, origen, clave, ...(listStyle ? { listStyle } : {}) } }
  })

export const documentVariablesFor = (form: TemplateForm, system: TemplateVariable[]): TemplateVariable[] => [
  ...formQuestions(form).map(({ question }) => ({ key: `${FORM}${SEPARATOR}${question.clave}`, label: question.nombre, sample: "" })),
  ...system.map((variable) => ({ ...variable, key: `${SYSTEM}${SEPARATOR}${variable.key}` })),
]

export const isEmptyDocument = (doc: DocumentNode): boolean => (doc.content ?? []).every((node) => node.type === "paragraph" && (node.content ?? []).length === 0)

const bold = (text: string): DocumentNode => ({ type: "paragraph", content: [{ type: "text", text, marks: [{ type: "bold" }] }] })

export const documentFromSections = (sections: SourceSection[], form: TemplateForm): DocumentNode => {
  const questions = new Set(formQuestions(form).map(({ question }) => question.clave))
  const content = sections.flatMap((section) => {
    const fields = section.fields.flatMap((field): DocumentNode[] => {
      const label = field.label_in_document !== false && field.label.trim() ? [bold(field.label)] : []
      if (questions.has(field.key)) return [...label, { type: "paragraph", content: [{ type: VARIABLE_NODE, attrs: { origen: FORM, clave: field.key } }] }]
      if (field.quien_llena === "institucional" && !hasNode(field.content, FOREIGN_NODES)) return [...label, ...(field.content.content ?? [])]
      return []
    })
    return [...(section.title.trim() ? [bold(section.title)] : []), ...fields]
  })
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] }
}
