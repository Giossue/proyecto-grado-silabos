import type { FieldDefinition } from "@superdoc-dev/template-builder"
import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { formQuestions } from "@silabos/shared/schemas/templateForm"

export const FORM_ORIGIN = "formulario"
export const SYSTEM_ORIGIN = "sistema"

export type WordField = FieldDefinition & { metadata: { clave: string } }

const field = (origin: string, key: string, label: string): WordField => {
  const clave = `${origin}:${key}`
  return { id: clave, label, metadata: { clave } }
}

export const wordFields = (sections: DraftSections, system: TemplateVariable[]): WordField[] => [
  ...formQuestions(formFromSections(sections, () => false)).map(({ question }) => field(FORM_ORIGIN, question.clave, question.nombre)),
  ...system.map((variable) => field(SYSTEM_ORIGIN, variable.key, variable.label)),
]

export const fieldOrigin = (clave: unknown): string | null => {
  const text = typeof clave === "string" ? clave : ""
  return text.startsWith(`${FORM_ORIGIN}:`) ? FORM_ORIGIN : text.startsWith(`${SYSTEM_ORIGIN}:`) ? SYSTEM_ORIGIN : null
}

export const tagClave = (tag: string | undefined): string | null => {
  if (!tag) return null
  try {
    const parsed: unknown = JSON.parse(tag)
    return parsed && typeof parsed === "object" && typeof (parsed as { clave?: unknown }).clave === "string" ? (parsed as { clave: string }).clave : null
  } catch {
    return null
  }
}

const escapeHtml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const fieldHtml = (item: WordField): string =>
  `<span data-structured-content="" data-alias="${escapeHtml(item.label)}" data-tag="${escapeHtml(JSON.stringify(item.metadata))}" data-lock-mode="contentLocked">${escapeHtml(item.label)}</span>`

export const initialDocumentHtml = (sections: DraftSections): string => {
  const questions = new Map(formQuestions(formFromSections(sections, () => false)).map(({ question }) => [question.clave, question]))
  return sections
    .map((section) => {
      const parts = section.fields.flatMap((item) => {
        const question = questions.get(item.key)
        if (!question) return []
        const label = item.label_in_document !== false && question.nombre.trim() ? `<p><strong>${escapeHtml(question.nombre)}</strong></p>` : ""
        return [`${label}<p>${fieldHtml(field(FORM_ORIGIN, question.clave, question.nombre))}</p>`]
      })
      return `${section.title.trim() ? `<p><strong>${escapeHtml(section.title)}</strong></p>` : ""}${parts.join("")}`
    })
    .join("")
}

export const WORD_TOOLBAR_TEXTS: Record<string, string> = {
  bold: "Negrita",
  fontFamily: "Tipo de letra",
  fontSize: "Tamaño de letra",
  italic: "Cursiva",
  underline: "Subrayado",
  highlight: "Color de resaltado",
  strikethrough: "Tachado",
  color: "Color del texto",
  search: "Buscar",
  link: "Vínculo",
  image: "Imagen",
  tableOfContents: "Tabla de contenido",
  table: "Insertar tabla",
  tableActions: "Opciones de la tabla",
  addRowBefore: "Insertar fila arriba",
  addRowAfter: "Insertar fila abajo",
  addColumnBefore: "Insertar columna a la izquierda",
  addColumnAfter: "Insertar columna a la derecha",
  deleteRow: "Eliminar fila",
  deleteColumn: "Eliminar columna",
  deleteTable: "Eliminar tabla",
  removeBorders: "Quitar bordes",
  mergeCells: "Combinar celdas",
  splitCell: "Dividir celda",
  fixTables: "Arreglar tablas",
  textAlign: "Alineación",
  bulletList: "Lista con viñetas",
  numberedList: "Lista numerada",
  indentLeft: "Reducir sangría",
  indentRight: "Aumentar sangría",
  directionLtr: "De izquierda a derecha",
  directionRtl: "De derecha a izquierda",
  zoom: "Zoom",
  undo: "Deshacer",
  redo: "Rehacer",
  clearFormatting: "Borrar formato",
  copyFormat: "Copiar formato",
  lineHeight: "Interlineado",
  formatText: "Estilo de texto",
  ruler: "Mostrar u ocultar la regla",
  formattingMarks: "Mostrar u ocultar marcas de formato",
  pageBreak: "Insertar salto de página",
  linkedStyles: "Estilos",
}

export const WORD_ARIA_LABELS: Record<string, string> = {
  Toolbar: "Barra de herramientas",
  "Font family": "Tipo de letra",
  "Font family options": "Opciones del tipo de letra",
  "Font size": "Tamaño de letra",
  "Font size options": "Opciones del tamaño de letra",
  Bold: "Negrita",
  Italic: "Cursiva",
  Underline: "Subrayado",
  Strikethrough: "Tachado",
  Color: "Color del texto",
  Highlight: "Color de resaltado",
  Link: "Vínculo",
  Image: "Imagen",
  Table: "Insertar tabla",
  "Table actions": "Opciones de la tabla",
  "Text align": "Alineación",
  "Align left": "Alinear a la izquierda",
  "Align center": "Centrar",
  "Align right": "Alinear a la derecha",
  Justify: "Justificar",
  "Bullet list": "Lista con viñetas",
  "Numbered list": "Lista numerada",
  "Left indent": "Reducir sangría",
  "Right indent": "Aumentar sangría",
  "Line height": "Interlineado",
  "Format text": "Estilo de texto",
  "Linked styles": "Estilos",
  "Clear formatting": "Borrar formato",
  "Format painter": "Copiar formato",
  Undo: "Deshacer",
  Redo: "Rehacer",
  "Overflow items": "Más opciones",
  "Insert page break": "Insertar salto de página",
  Search: "Buscar",
}

export const WORD_TOOLBAR_EXCLUDED = ["ai", "trackChanges", "trackChangesAccept", "trackChangesReject", "trackChangesOriginal", "trackChangesFinal", "documentMode"]
