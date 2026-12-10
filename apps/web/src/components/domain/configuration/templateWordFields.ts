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
  "Toolbar separator": "Separador",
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

export const OUTSIDE_WORD = "data-editor-ui-surface"
export const WORD_TOOLBAR_ID = "plantilla-cinta-word"

export const WORD_TOOLBAR_ITEMS = ["zoom", "fontFamily", "fontSize", "bold", "italic", "underline", "strike", "color", "link", "image", "table", "tableActions", "textAlign", "list", "numberedlist", "indentleft", "indentright", "lineHeight", "pageBreak", "wideSheet", "facultyLogo", "separator", "overflow"]

export const FACULTY_LOGO = {
  name: "facultyLogo",
  label: "Logo de la facultad",
  mark: "logo_facultad",
  source: "/plantilla/logo-facultad.png",
  size: { width: 160, height: 48 },
  icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 18v-7"/><path d="M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/></svg>',
}

export const PAGE_BREAK = {
  name: "pageBreak",
  label: "Salto de página",
  icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style="fill:none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3"/><path d="M3 12h2"/><path d="M8 12h2"/><path d="M14 12h2"/><path d="M19 12h2"/><path d="M5 21v-4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/></svg>',
}

export const WIDE_SHEET = {
  name: "wideSheet",
  label: "Hoja horizontal",
  icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style="fill:none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5z"/><path d="M15 5v5a2 2 0 0 0 2 2h5"/></svg>',
}

export const WORD_TOOLBAR_GROUPS = { left: ["undo", "redo"], center: WORD_TOOLBAR_ITEMS, right: [] }

export const WORD_UI_TEXTS: Record<string, string> = {
  "Insert row above": "Insertar fila arriba",
  "Insert row below": "Insertar fila abajo",
  "Insert column left": "Insertar columna a la izquierda",
  "Insert column right": "Insertar columna a la derecha",
  "Delete row": "Eliminar fila",
  "Delete column": "Eliminar columna",
  "Delete table": "Eliminar tabla",
  "Remove borders": "Quitar bordes",
  "Merge cells": "Combinar celdas",
  "Split cell": "Dividir celda",
  "Fix tables": "Arreglar tablas",
  "Insert text": "Insertar texto",
  "Replace text": "Reemplazar texto",
  "Insert link": "Insertar vínculo",
  "Insert table": "Insertar tabla",
  "Edit table": "Editar tabla",
  Cut: "Cortar",
  Copy: "Copiar",
  Paste: "Pegar",
  "Remove section": "Quitar sección",
  "Create section": "Crear sección",
  "Accept change": "Aceptar cambio",
  "Reject change": "Rechazar cambio",
  "Cell background": "Fondo de la celda",
  "Update table of contents": "Actualizar la tabla de contenido",
  "Restart numbering": "Reiniciar la numeración",
  "Continue numbering": "Continuar la numeración",
  "Decrease indent": "Reducir sangría",
  "Increase indent": "Aumentar sangría",
  "No matching commands": "No hay opciones con ese nombre",
  "Add link": "Agregar vínculo",
  "Edit link": "Editar vínculo",
  "Link details": "Datos del vínculo",
  "Page anchor": "Marcador",
  Text: "Texto",
  "Type or paste a link": "Escriba o pegue un vínculo",
  Remove: "Quitar",
  Apply: "Aplicar",
}

const WORD_UI_SELECTOR = `[data-word-frame], #${WORD_TOOLBAR_ID}, [data-sd-part="dropdown-menu"], .sd-font-combobox__listbox`
const WORD_CONTENT = ".ProseMirror, .superdoc-page"

const translateWordElement = (element: Element): void => {
  const label = element.getAttribute("aria-label")
  const spanishLabel = label === null ? undefined : WORD_ARIA_LABELS[label]
  if (spanishLabel) element.setAttribute("aria-label", spanishLabel)
  const placeholder = element.getAttribute("placeholder")
  const spanishPlaceholder = placeholder === null ? undefined : WORD_UI_TEXTS[placeholder]
  if (spanishPlaceholder) element.setAttribute("placeholder", spanishPlaceholder)
  const hint = element.matches(WORD_HINT_SELECTOR) ? spanishHint(element.textContent ?? "") : null
  if (hint) {
    element.textContent = hint
    return
  }
  for (const child of element.childNodes) {
    const text = child.nodeType === Node.TEXT_NODE ? (child.nodeValue ?? "") : ""
    const spanish = WORD_UI_TEXTS[text.trim()]
    if (spanish) child.nodeValue = text.replace(text.trim(), spanish)
  }
}

/** Puts SuperDoc's English interface in Spanish under the element, never the text of the document itself. */
export const translateWordTree = (element: Element): void => {
  if (element.closest(WORD_CONTENT)) return
  const scopes = element.closest(WORD_UI_SELECTOR) ? [element] : [...element.querySelectorAll(WORD_UI_SELECTOR)]
  for (const scope of scopes) {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT, { acceptNode: (node) => ((node as Element).matches(WORD_CONTENT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) })
    for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) translateWordElement(node as Element)
  }
}
