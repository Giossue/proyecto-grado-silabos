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

const STORIES: Record<string, string> = { header: "el encabezado", footer: "el pie de página" }
const story = (kind: string): string => STORIES[kind.toLowerCase()] ?? kind

export const WORD_HINT_SELECTOR = ".presentation-editor__hover-tooltip, .presentation-editor__mode-banner, [aria-live]"

export const spanishHint = (text: string): string | null => {
  const hover = /^Double-click to edit (header|footer)$/.exec(text)
  if (hover) return `Doble clic para editar ${story(hover[1]!)}`
  const editing = /^Editing (Header|Footer) \(/.exec(text)
  if (editing) return text.includes("Press Esc") ? `Editando ${story(editing[1]!)} · Esc para volver` : `Editando ${story(editing[1]!)}`
  return text === "Exited header/footer edit mode." ? "De vuelta en el documento" : null
}

export const WORD_ARIA_LABELS: Record<string, string> = {
  Toolbar: "Barra de herramientas",
  "Font family": "Tipo de letra",
  "Font family options": "Opciones del tipo de letra",
  "Font size": "Tamaño de letra",
  "Font size options": "Opciones del tamaño de letra",
  "Bullet list options": "Opciones de la lista con viñetas",
  "Numbered list options": "Opciones de la lista numerada",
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

export const WORD_TOOLBAR_ID = "plantilla-cinta-word"

export const WORD_TOOLBAR_ITEMS = ["zoom", "fontFamily", "fontSize", "bold", "italic", "underline", "strike", "color", "link", "image", "table", "tableActions", "textAlign", "list", "numberedlist", "indentleft", "indentright", "lineHeight", "separator", "overflow"]

export const WORD_TOOLBAR_GROUPS = { left: [], center: WORD_TOOLBAR_ITEMS, right: [] }
