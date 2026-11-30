"use client"

import { Extension, type Editor } from "@tiptap/core"
import type { Node as ProseNode } from "@tiptap/pm/model"
import { Plugin } from "@tiptap/pm/state"
import { Table, TableRow } from "@tiptap/extension-table"
import TextAlign from "@tiptap/extension-text-align"
import { Color, TextStyle } from "@tiptap/extension-text-style"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { IconBold, IconBraces, IconChevronDown, IconItalic, IconList, IconListNumbers, IconPlus, IconSettings, IconTable, IconTrash, IconUnderline } from "@tabler/icons-react"
import { useEffect, useImperativeHandle, useMemo, useState, type ReactNode, type Ref } from "react"
import { TemplateResponseTool } from "@/components/domain/configuration/TemplateResponseTool"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { DocumentBlock, DocumentResponse, DocumentTableCell, DocumentTableHeader, DocumentVariable, DocumentWithBlocks, variableNode } from "@/components/domain/syllabus/fieldDocumentExtensions"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { characterLimitPlugin } from "@/lib/editorCharacterLimit"
import { pageSpacersPlugin } from "@/lib/editorPageSpacers"
import { onlyTeacherWrites } from "@/lib/fieldResponses"
import { DOCUMENT_CELL_COLORS, paintCell } from "@/lib/documentPalette"
import { RESPONSE_NODE } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode, TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { cn } from "@/lib/utils"
import { emptyDocument } from "@/types/configuration"
import "./FreeTextEditor.css"

export type FreeTextEditorHandle = { editor: Editor | null }

type FreeTextEditorProps = {
  id: string
  label: string
  value?: DocumentNode | null
  onValueChange?: (value: DocumentNode) => void
  disabled?: boolean
  variables?: TemplateVariable[]
  bare?: boolean
  toolbar?: boolean
  blocks?: "configure" | "fill"
  allowTables?: boolean
  align?: boolean
  spaces?: boolean
  lockTables?: boolean
  limit?: number | null
  rowTables?: Array<DocumentNode | null>
  ref?: Ref<FreeTextEditorHandle>
}

type Slash = { open: boolean; left: number; top: number; query: string; index: number }

const NO_VARIABLES: TemplateVariable[] = []
const NO_ROW_TABLES: Array<DocumentNode | null> = []
const ROW_ADDED = "rowAdded"
const MAX_TABLE_ROWS = 100
const CLOSED: Slash = { open: false, left: 0, top: 0, query: "", index: 0 }
const SLASH_PATTERN = /(?:^|\s)\/([\p{L}\p{N}_ ]{0,24})$/u

const PageSpacers = Extension.create({ name: "pageSpacers", addProseMirrorPlugins: () => [pageSpacersPlugin()] })

const spaceCount = (document: { descendants: (visit: (node: { type: { name: string } }) => void) => void }): number => {
  let count = 0
  document.descendants((node) => {
    if (node.type.name === RESPONSE_NODE) count += 1
  })
  return count
}

// The coordinator's field takes one space for the teacher, so pasting cannot add another. Loading a stored value is not an edit.
const OneSpace = Extension.create({
  name: "oneSpace",
  addProseMirrorPlugins: () => [
    new Plugin({
      filterTransaction: (transaction, state) =>
        !transaction.docChanged || Boolean(transaction.getMeta("preventUpdate")) || Boolean(transaction.getMeta(ROW_ADDED)) || spaceCount(transaction.doc) <= Math.max(1, spaceCount(state.doc)),
    }),
  ],
})

const isHeaderRow = (row: ProseNode): boolean => {
  for (let index = 0; index < row.childCount; index++) if (row.child(index).type.name !== "tableHeader") return false
  return true
}

const childrenOf = (node: ProseNode): ProseNode[] => Array.from({ length: node.childCount }, (_, index) => node.child(index))

const headerCount = (table: ProseNode): number => {
  const first = childrenOf(table).findIndex((row) => !isHeaderRow(row))
  return first < 0 ? table.childCount : first
}

const rowShape = (row: ProseNode): string =>
  JSON.stringify(childrenOf(row).map((cell) => [cell.type.name, cell.attrs.colspan ?? 1, cell.attrs.rowspan ?? 1, cell.type.name === "tableHeader" ? cell.textContent : null]))

const fixedShape = (document: ProseNode, admitsRows: boolean[]): string => {
  const parts: unknown[] = []
  let table = 0
  document.descendants((node) => {
    if (node.type.name === "documentBlock") parts.push(["block", node.attrs.kind, node.attrs.props])
    if (node.type.name !== "table") return true
    const rows = childrenOf(node).map(rowShape)
    if (admitsRows[table++]) {
      const headers = headerCount(node)
      const body = rows.slice(headers)
      parts.push(["table", rows.slice(0, headers), body.length > 0 ? [...new Set(body)] : null])
    } else parts.push(["table", rows])
    return false
  })
  return JSON.stringify(parts)
}

const protectedTables = (admitsRows: boolean[]) =>
  Extension.create({
    name: "protectedTables",
    addProseMirrorPlugins: () => [
      new Plugin({
        filterTransaction: (transaction, state) =>
          !transaction.docChanged || Boolean(transaction.getMeta("preventUpdate")) || fixedShape(transaction.doc, admitsRows) === fixedShape(state.doc, admitsRows),
      }),
    ],
  })

type RowPlace = { table: ProseNode; position: number; index: number | null }

const rowPlace = (editor: Editor, rowTables: Array<DocumentNode | null>): RowPlace | null => {
  const cursor = editor.state.selection.from
  const found: RowPlace[] = []
  let under: RowPlace | null = null
  let count = 0
  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== "table") return true
    if (rowTables[count++]) {
      const place: RowPlace = { table: node, position, index: null }
      let start = position + 1
      childrenOf(node).forEach((row, index) => {
        if (cursor > start && cursor < start + row.nodeSize) under = { ...place, index: index < headerCount(node) ? null : index }
        start += row.nodeSize
      })
      found.push(place)
    }
    return false
  })
  return under ?? found[0] ?? null
}

const rowPosition = (place: RowPlace, index: number): number =>
  childrenOf(place.table).slice(0, index).reduce((position, row) => position + row.nodeSize, place.position + 1)

const rowTemplateOf = (editor: Editor, place: RowPlace, rowTables: Array<DocumentNode | null>): DocumentNode | null => {
  const tables: number[] = []
  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== "table") return true
    tables.push(position)
    return false
  })
  return rowTables[tables.indexOf(place.position)] ?? null
}

type LimitStorage = { limit: number | null }
type SlashStorage = { handle: ((event: KeyboardEvent) => boolean) | null }

const CharacterLimit = Extension.create<unknown, LimitStorage>({
  name: "characterLimit",
  addStorage: () => ({ limit: null }),
  addProseMirrorPlugins() {
    const storage = this.storage
    return [characterLimitPlugin(() => storage.limit)]
  },
})

const SlashKeys = Extension.create<unknown, SlashStorage>({
  name: "slashKeys",
  addStorage: () => ({ handle: null }),
  addProseMirrorPlugins() {
    const storage = this.storage
    return [new Plugin({ props: { handleKeyDown: (_view, event) => storage.handle?.(event) ?? false } })]
  },
})

const storageOf = (editor: Editor): { characterLimit: LimitStorage; slashKeys: SlashStorage } =>
  editor.storage as unknown as { characterLimit: LimitStorage; slashKeys: SlashStorage }

type ExtensionOptions = { bare: boolean; align: boolean; spaces: boolean; lockTables: boolean; admitsRows: boolean[]; blocks: "configure" | "fill"; labels: Record<string, string> }

const editorExtensions = ({ bare, align, spaces, lockTables, admitsRows, blocks, labels }: ExtensionOptions) => [
  ...(spaces ? [OneSpace] : []),
  ...(spaces || lockTables ? [protectedTables(admitsRows)] : []),
  StarterKit.configure({ document: false, heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, link: false, strike: false, ...(bare ? { trailingNode: false } : {}) }),
  ...(align ? [TextAlign.configure({ types: ["paragraph"], alignments: ["left", "center", "right", "justify"] })] : []),
  TextStyle,
  Color,
  Table.configure({ resizable: false }),
  TableRow,
  DocumentTableHeader,
  DocumentTableCell,
  DocumentWithBlocks,
  PageSpacers,
  CharacterLimit,
  SlashKeys,
  DocumentBlock.configure({ mode: blocks }),
  DocumentVariable.configure({ labels }),
  DocumentResponse.configure({ checks: spaces }),
]

const slashMatches = (variables: TemplateVariable[], query: string): TemplateVariable[] =>
  variables.filter((item) => item.label.toLowerCase().includes(query.toLowerCase())).slice(0, 8)

const PRESSED_TOOL = "group-focus-within/editor:aria-pressed:bg-primary group-focus-within/editor:aria-pressed:text-primary-foreground"

function Separator() {
  return <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
}

function ToolButton({ label, pressed, disabled, onClick, children }: { label: string; pressed?: boolean; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <IconTooltip label={label}>
      <Button type="button" variant="ghost" size="icon-sm" className={PRESSED_TOOL} aria-label={label} aria-pressed={pressed} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onClick}>
        {children}
      </Button>
    </IconTooltip>
  )
}

export function FreeTextEditor({
  id,
  label,
  value = null,
  onValueChange,
  disabled = false,
  variables = NO_VARIABLES,
  bare = false,
  toolbar = true,
  blocks = "fill",
  allowTables = true,
  align = false,
  spaces = false,
  lockTables = false,
  limit = null,
  rowTables = NO_ROW_TABLES,
  ref,
}: FreeTextEditorProps) {
  const [slash, setSlash] = useState<Slash>(CLOSED)

  const closeSlash = (): void => setSlash((current) => (current.open ? { ...current, open: false } : current))
  const refreshSlash = (current: Editor): void => {
    const { state, view } = current
    const { $from, empty } = state.selection
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc")
    const match = SLASH_PATTERN.exec(before)
    if (!empty || !match || disabled || variables.length === 0) {
      closeSlash()
      return
    }
    const coords = view.coordsAtPos($from.pos)
    const query = match[1] ?? ""
    setSlash((previous) => ({ open: true, left: coords.left, top: coords.bottom + 4, query, index: query === previous.query ? previous.index : 0 }))
  }

  const [setup] = useState(() => ({
    content: value ?? emptyDocument(),
    editorProps: {
      handleDrop: () => true,
      handleDOMEvents: {
        dragstart: (_view: unknown, event: DragEvent) => {
          event.preventDefault()
          return true
        },
      },
      attributes: { id, "aria-label": label, role: "textbox", "aria-multiline": "true", class: "free-text-editor__content" },
    },
    extensions: editorExtensions({ bare, align, spaces, lockTables, admitsRows: rowTables.map(Boolean), blocks, labels: Object.fromEntries(variables.map((item) => [item.key, item.label])) }),
  }))

  const editorProps = useMemo(() => ({ ...setup.editorProps, attributes: { ...setup.editorProps.attributes, "aria-label": label } }), [setup, label])

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    content: setup.content,
    editable: !disabled,
    editorProps,
    extensions: setup.extensions,
    onUpdate: ({ editor: current }) => {
      onValueChange?.(current.getJSON() as DocumentNode)
      refreshSlash(current)
    },
    onSelectionUpdate: ({ editor: current }) => refreshSlash(current),
    onBlur: () => closeSlash(),
  })

  // With «Texto libre» only the teacher writes, so the field is closed to the coordinator.
  const readOnly = disabled || (spaces && editor !== null && onlyTeacherWrites(editor.getJSON() as DocumentNode))

  const slashItems = slash.open ? slashMatches(variables, slash.query) : []
  const chooseSlash = (key: string): void => {
    const variable = variables.find((item) => item.key === key)
    if (!variable || !editor) return
    const to = editor.state.selection.from
    editor.chain().focus().deleteRange({ from: to - slash.query.length - 1, to }).insertContent(variableNode(variable)).run()
    closeSlash()
  }
  const onSlashKey = (event: KeyboardEvent): boolean => {
    if (!slash.open || slashItems.length === 0) return false
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1
      setSlash({ ...slash, index: (slash.index + step + slashItems.length) % slashItems.length })
      return true
    }
    if (event.key === "Enter" || event.key === "Tab") {
      chooseSlash(slashItems[slash.index]!.key)
      return true
    }
    if (event.key === "Escape") {
      closeSlash()
      return true
    }
    return false
  }

  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    const storage = storageOf(editor)
    storage.characterLimit.limit = limit
    storage.slashKeys.handle = onSlashKey
  })

  useImperativeHandle(ref, () => ({ editor }), [editor])

  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.isEditable === readOnly) editor.setEditable(!readOnly, false)
  }, [editor, readOnly])

  useEffect(() => {
    if (editor && !editor.isDestroyed && JSON.stringify(value ?? emptyDocument()) !== JSON.stringify(editor.getJSON())) {
      editor.commands.setContent(value ?? emptyDocument(), { emitUpdate: false })
    }
  }, [editor, value])

  const hasTable = allowTables && JSON.stringify(value ?? {}).includes('"type":"table"')

  const addTableRow = (): void => {
    if (!editor || disabled) return
    if (editor.isActive("table")) {
      editor.chain().focus().addRowAfter().run()
      return
    }
    let lastCell = -1
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === "tableCell" || node.type.name === "tableHeader") lastCell = position
    })
    if (lastCell >= 0) editor.chain().focus().setTextSelection(lastCell + 2).addRowAfter().run()
  }
  const place = editor && rowTables.some(Boolean) ? rowPlace(editor, rowTables) : null
  const bodyRows = place ? place.table.childCount - headerCount(place.table) : 0
  const addRow = (): void => {
    if (!editor || !place || readOnly) return
    const row = rowTemplateOf(editor, place, rowTables)
    if (!row) return
    const at = rowPosition(place, place.index === null ? place.table.childCount : place.index + 1)
    editor.view.dispatch(editor.state.tr.insert(at, editor.schema.nodeFromJSON(row)).setMeta(ROW_ADDED, true))
  }
  const removeRow = (): void => {
    if (!editor || !place || place.index === null || bodyRows <= 1 || readOnly) return
    const at = rowPosition(place, place.index)
    editor.view.dispatch(editor.state.tr.delete(at, at + place.table.child(place.index).nodeSize))
  }
  const insertVariable = (key: string): void => {
    const variable = variables.find((item) => item.key === key)
    if (!variable || disabled) return
    editor?.chain().focus().insertContent(variableNode(variable)).run()
  }

  return (
    <div className={cn("free-text-editor group/editor flex min-w-0 flex-col", spaces && "free-text-editor--app", bare ? "bg-transparent" : "rounded-md border border-border bg-background")} data-disabled={disabled || undefined}>
      {editor && toolbar ? (
        <div role="toolbar" aria-label={`Formato de ${label}`} className="flex flex-wrap items-center gap-1 border-b p-1.5">
          <ToolButton label="Negrita" pressed={editor.isActive("bold")} disabled={readOnly} onClick={() => editor.chain().focus().toggleBold().run()}>
            <IconBold aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Cursiva" pressed={editor.isActive("italic")} disabled={readOnly} onClick={() => editor.chain().focus().toggleItalic().run()}>
            <IconItalic aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Subrayado" pressed={editor.isActive("underline")} disabled={readOnly} onClick={() => editor.chain().focus().toggleUnderline().run()}>
            <IconUnderline aria-hidden="true" />
          </ToolButton>
          <Separator />
          <ToolButton label="Lista con viñetas" pressed={editor.isActive("bulletList")} disabled={readOnly} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            <IconList aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Lista numerada" pressed={editor.isActive("orderedList")} disabled={readOnly} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
            <IconListNumbers aria-hidden="true" />
          </ToolButton>
          {spaces ? (
            <>
              <Separator />
              <TemplateResponseTool
                advanced={false}
                editor={editor}
                disabled={disabled}
                label="Configurar campo"
                icon={IconSettings}
                hint=""
                optionsHint="Escriba las opciones que podrá elegir el docente"
              />
            </>
          ) : null}
          {allowTables ? (
            <ToolButton label="Insertar tabla" disabled={disabled} onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
              <IconTable aria-hidden="true" />
            </ToolButton>
          ) : null}
          {editor.isActive("table") && !spaces && !lockTables ? (
            <>
              <Separator />
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => editor.chain().focus().addRowAfter().run()}>
                + Fila
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => editor.chain().focus().deleteRow().run()}>
                − Fila
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => editor.chain().focus().addColumnAfter().run()}>
                + Columna
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => editor.chain().focus().deleteColumn().run()}>
                − Columna
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={disabled || !editor.can().mergeCells()} onClick={() => editor.chain().focus().mergeCells().run()}>
                Combinar
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={disabled || !editor.can().splitCell()} onClick={() => editor.chain().focus().splitCell().run()}>
                Separar
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => editor.chain().focus().toggleHeaderCell().run()}>
                Encabezado
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" aria-label="Fondo de celda" disabled={disabled}>
                    Fondo
                    <IconChevronDown data-icon="inline-end" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {DOCUMENT_CELL_COLORS.map((color) => (
                    <DropdownMenuItem key={color.value ?? "none"} onSelect={() => paintCell(editor.chain().focus(), color).run()}>
                      {color.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => editor.chain().focus().deleteTable().run()}>
                Quitar tabla
              </Button>
              <Separator />
            </>
          ) : null}
          {variables.length ? (
            <MenuTooltip label="Insertar dato del sistema">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Insertar dato del sistema" disabled={disabled}>
                    <IconBraces aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="max-h-72 overflow-y-auto">
                  <DropdownMenuLabel>Datos del sistema</DropdownMenuLabel>
                  {variables.map((variable) => (
                    <DropdownMenuItem key={variable.key} onSelect={() => insertVariable(variable.key)}>
                      {variable.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </MenuTooltip>
          ) : null}
        </div>
      ) : null}
      <EditorContent editor={editor} className={cn("overflow-x-auto", !bare && "free-text-editor__area min-h-32 px-3 py-2 text-sm")} />
      {editor && toolbar && hasTable && !disabled ? (
        <div className="px-3 pb-2">
          <Button type="button" variant="outline" size="sm" onMouseDown={(event) => event.preventDefault()} onClick={addTableRow}>
            <IconPlus data-icon="inline-start" aria-hidden="true" />
            Agregar fila
          </Button>
        </div>
      ) : null}
      {toolbar && place && !readOnly ? (
        <div className="flex flex-wrap gap-2 px-3 pb-2">
          <Button type="button" variant="outline" size="sm" disabled={place.table.childCount >= MAX_TABLE_ROWS} onMouseDown={(event) => event.preventDefault()} onClick={addRow}>
            <IconPlus data-icon="inline-start" aria-hidden="true" />
            Agregar fila
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={place.index === null || bodyRows <= 1} onMouseDown={(event) => event.preventDefault()} onClick={removeRow}>
            <IconTrash data-icon="inline-start" aria-hidden="true" />
            Quitar fila
          </Button>
        </div>
      ) : null}
      {slash.open && slashItems.length ? (
        <div
          role="listbox"
          aria-label="Datos del sistema"
          className="fixed z-50 flex min-w-48 flex-col rounded-md bg-popover p-1 text-sm shadow-menu ring-1 ring-surface-ring"
          style={{ left: `${slash.left}px`, top: `${slash.top}px` }}
        >
          {slashItems.map((item, position) => (
            <Button
              key={item.key}
              type="button"
              variant="ghost"
              size="sm"
              role="option"
              aria-selected={position === slash.index}
              className={cn("justify-start", position === slash.index && "bg-accent text-accent-foreground")}
              onMouseDown={(event) => {
                event.preventDefault()
                chooseSlash(item.key)
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
