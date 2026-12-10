"use client"

import { Extension, type Editor } from "@tiptap/core"
import type { Node as ProseNode } from "@tiptap/pm/model"
import { Plugin, TextSelection, type Transaction } from "@tiptap/pm/state"
import type { EditorView } from "@tiptap/pm/view"
import { Table, TableRow } from "@tiptap/extension-table"
import TextAlign from "@tiptap/extension-text-align"
import { Color, TextStyle } from "@tiptap/extension-text-style"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { Bold, Braces, ChevronDown, Italic, List, ListOrdered, ListPlus, Plus, Settings, Table2, Underline } from "lucide-react"
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react"
import { TemplateResponseTool } from "@/components/domain/configuration/TemplateResponseTool"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { DocumentBlock, DocumentResponse, DocumentTableCell, DocumentTableHeader, DocumentVariable, DocumentWithBlocks, variableNode } from "@/components/domain/syllabus/fieldDocumentExtensions"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { pageSpacersPlugin } from "@/lib/editorPageSpacers"
import { onlyTeacherWrites } from "@/lib/fieldResponses"
import { DOCUMENT_CELL_COLORS, paintCell } from "@/lib/documentPalette"
import { RESPONSE_NODE, type TeacherOptions } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode, TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { cn } from "@/lib/utils"
import { useOptionsFor } from "@/components/domain/syllabus/OptionBankContext"
import { OptionsButton, useFocusWithin } from "@/components/domain/syllabus/OptionsButton"
import { emptyDocument } from "@/types/configuration"
import "./FreeTextEditor.css"

export type FreeTextEditorHandle = { editor: Editor | null }

type FreeTextEditorProps = {
  id: string
  label: string
  describedBy?: string
  value?: DocumentNode | null
  onValueChange?: (value: DocumentNode) => void
  disabled?: boolean
  variables?: TemplateVariable[]
  variablesLabel?: string
  variableGroups?: Array<{ label: string; keys: string[] }>
  bare?: boolean
  toolbar?: boolean
  blocks?: "configure" | "fill"
  allowTables?: boolean
  align?: boolean
  spaces?: boolean
  lockTables?: boolean
  options?: TeacherOptions | null
  plainPaste?: boolean
  ref?: Ref<FreeTextEditorHandle>
}

type Slash = { open: boolean; left: number; top: number; query: string; index: number }

const NO_VARIABLES: TemplateVariable[] = []
const CLOSED: Slash = { open: false, left: 0, top: 0, query: "", index: 0 }
const SLASH_PATTERN = /(?:^|\s)\/([\p{L}\p{N}_ ]{0,24})$/u

const PageSpacers = Extension.create({ name: "pageSpacers", addProseMirrorPlugins: () => [pageSpacersPlugin()] })

const CellClick = Extension.create({
  name: "cellClick",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handleDOMEvents: {
          mousedown: (view, event) => {
            if (event.button !== 0 || event.shiftKey || !view.editable || !(event.target instanceof Element)) return false
            const cell = event.target.closest("td, th")
            if (cell === null || event.target !== cell || !view.dom.contains(cell)) return false
            const end = view.posAtDOM(cell, cell.childNodes.length)
            view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(end), -1)))
            view.focus()
            event.preventDefault()
            return true
          },
        },
      },
    }),
  ],
})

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
        !transaction.docChanged || Boolean(transaction.getMeta("preventUpdate")) || spaceCount(transaction.doc) <= Math.max(1, spaceCount(state.doc)),
    }),
  ],
})

const childrenOf = (node: ProseNode): ProseNode[] => Array.from({ length: node.childCount }, (_, index) => node.child(index))

const rowShape = (row: ProseNode): string =>
  JSON.stringify(childrenOf(row).map((cell) => [cell.type.name, cell.attrs.colspan ?? 1, cell.attrs.rowspan ?? 1, cell.type.name === "tableHeader" ? cell.textContent : null]))

const fixedShape = (document: ProseNode): string => {
  const parts: unknown[] = []
  document.descendants((node) => {
    if (node.type.name === "documentBlock") parts.push(["block", node.attrs.kind, node.attrs.props])
    if (node.type.name !== "table") return true
    parts.push(["table", childrenOf(node).map(rowShape)])
    return false
  })
  return JSON.stringify(parts)
}

const ProtectedTables = Extension.create({
  name: "protectedTables",
  addProseMirrorPlugins: () => [
    new Plugin({
      filterTransaction: (transaction, state) =>
        !transaction.docChanged || Boolean(transaction.getMeta("preventUpdate")) || fixedShape(transaction.doc) === fixedShape(state.doc),
    }),
  ],
})

type SlashStorage = { handle: ((event: KeyboardEvent) => boolean) | null }

const SlashKeys = Extension.create<unknown, SlashStorage>({
  name: "slashKeys",
  addStorage: () => ({ handle: null }),
  addProseMirrorPlugins() {
    const storage = this.storage
    return [new Plugin({ props: { handleKeyDown: (_view, event) => storage.handle?.(event) ?? false } })]
  },
})

const storageOf = (editor: Editor): { slashKeys: SlashStorage } =>
  editor.storage as unknown as { slashKeys: SlashStorage }

type ExtensionOptions = { bare: boolean; align: boolean; spaces: boolean; lockTables: boolean; blocks: "configure" | "fill"; labels: Record<string, string> }

const editorExtensions = ({ bare, align, spaces, lockTables, blocks, labels }: ExtensionOptions) => [
  ...(spaces ? [OneSpace] : []),
  ...(spaces || lockTables ? [ProtectedTables] : []),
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
  CellClick,
  SlashKeys,
  DocumentBlock.configure({ mode: blocks }),
  DocumentVariable.configure({ labels }),
  DocumentResponse.configure({ checks: spaces }),
]

const slashMatches = (variables: TemplateVariable[], query: string): TemplateVariable[] =>
  variables.filter((item) => item.label.toLowerCase().includes(query.toLowerCase())).slice(0, 8)

const pasteText = (editor: Editor, text: string, focus: boolean): void => {
  const before = editor.state.selection.$from.nodeBefore?.text?.slice(-1) ?? ""
  const spaced = before !== "" && !/\s/u.test(before)
  const chain = focus ? editor.chain().focus() : editor.chain()
  chain.insertContent({ type: "text", text: spaced ? ` ${text}` : text }).run()
}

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
  describedBy,
  value = null,
  onValueChange,
  disabled = false,
  variables = NO_VARIABLES,
  variablesLabel = "Insertar dato del sistema",
  variableGroups,
  bare = false,
  toolbar = true,
  blocks = "fill",
  allowTables = true,
  align = false,
  spaces = false,
  lockTables = false,
  options = null,
  plainPaste = false,
  ref,
}: FreeTextEditorProps) {
  const [slash, setSlash] = useState<Slash>(CLOSED)
  const optionsFor = useOptionsFor()
  const { focused, focusProps } = useFocusWithin()
  const pasted = useRef<{ from: number; to: number; text: string } | null>(null)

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
      handlePaste: (view: EditorView, event: ClipboardEvent) => {
        if (!plainPaste || !event.clipboardData?.types.includes("text/html")) return false
        view.pasteText(event.clipboardData.getData("text/plain"), new Event("paste") as ClipboardEvent)
        return true
      },
      handleDOMEvents: {
        dragstart: (_view: unknown, event: DragEvent) => {
          event.preventDefault()
          return true
        },
      },
      attributes: { id, "aria-label": label, role: "textbox", "aria-multiline": "true", spellcheck: "true", lang: "es", class: "free-text-editor__content" },
    },
    extensions: editorExtensions({ bare, align, spaces, lockTables, blocks, labels: Object.fromEntries(variables.map((item) => [item.key, item.label])) }),
  }))

  const editorProps = useMemo(
    () => ({ ...setup.editorProps, attributes: { ...setup.editorProps.attributes, "aria-label": label, ...(describedBy ? { "aria-describedby": describedBy } : {}) } }),
    [setup, label, describedBy],
  )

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
  useEffect(() => {
    if (!editor) return
    const follow = ({ transaction }: { transaction: Transaction }): void => {
      const range = pasted.current
      if (range === null || !transaction.docChanged) return
      pasted.current = { ...range, from: transaction.mapping.map(range.from, -1), to: transaction.mapping.map(range.to, 1) }
    }
    editor.on("transaction", follow)
    return () => {
      editor.off("transaction", follow)
    }
  }, [editor])
  const choices = (options?.options ?? []).filter((option) => option.trim() !== "")
  const insertOption = (text: string): void => {
    if (!editor || readOnly || !options) return
    const node = { type: "text", text }
    const previous = pasted.current
    const intact = options.kind === "una" && previous !== null && previous.to <= editor.state.doc.content.size && editor.state.doc.textBetween(previous.from, previous.to) === previous.text
    if (intact) {
      editor.chain().focus().insertContentAt({ from: previous.from, to: previous.to }, node).run()
      pasted.current = { from: previous.from, to: previous.from + text.length, text }
      return
    }
    pasteText(editor, text, true)
    const end = editor.state.selection.from
    pasted.current = { from: end - text.length, to: end, text }
  }
  const bankOptions = optionsFor()
  const offered = bankOptions.length > 0 && !readOnly
  const pickBankOption = (text: string): void => {
    if (editor && !readOnly) pasteText(editor, text, false)
  }
  const insertVariable = (key: string): void => {
    const variable = variables.find((item) => item.key === key)
    if (!variable || disabled) return
    editor?.chain().focus().insertContent(variableNode(variable)).run()
  }

  return (
    <div
      className={cn("free-text-editor group/editor flex min-w-0 flex-col", spaces && "free-text-editor--app", bare ? "bg-transparent" : "rounded-md border border-border bg-background", offered && "relative")}
      data-disabled={disabled || undefined}
      {...(offered ? focusProps : {})}
    >
      {editor && toolbar ? (
        <div role="toolbar" aria-label={`Formato de ${label}`} className="flex flex-wrap items-center gap-1 border-b p-1.5">
          <ToolButton label="Negrita" pressed={editor.isActive("bold")} disabled={readOnly} onClick={() => editor.chain().focus().toggleBold().run()}>
            <Bold aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Cursiva" pressed={editor.isActive("italic")} disabled={readOnly} onClick={() => editor.chain().focus().toggleItalic().run()}>
            <Italic aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Subrayado" pressed={editor.isActive("underline")} disabled={readOnly} onClick={() => editor.chain().focus().toggleUnderline().run()}>
            <Underline aria-hidden="true" />
          </ToolButton>
          <Separator />
          <ToolButton label="Lista con viñetas" pressed={editor.isActive("bulletList")} disabled={readOnly} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            <List aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Lista numerada" pressed={editor.isActive("orderedList")} disabled={readOnly} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
            <ListOrdered aria-hidden="true" />
          </ToolButton>
          {spaces ? (
            <>
              <Separator />
              <TemplateResponseTool
                advanced={false}
                editor={editor}
                disabled={disabled}
                label="Configurar campo"
                icon={Settings}
                hint=""
                optionsHint="Escriba las opciones que podrá elegir el docente"
              />
            </>
          ) : null}
          {choices.length > 0 ? (
            <>
              <Separator />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" disabled={readOnly} onMouseDown={(event) => event.preventDefault()}>
                    <ListPlus data-icon="inline-start" aria-hidden="true" />
                    Insertar opción
                    <ChevronDown data-icon="inline-end" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="max-h-72 max-w-80 overflow-y-auto">
                  <DropdownMenuLabel>{options?.kind === "una" ? "Elija una opción" : "Elija las opciones"}</DropdownMenuLabel>
                  {choices.map((option) => (
                    <DropdownMenuItem key={option} className="whitespace-normal" onSelect={() => insertOption(option)}>
                      {option}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null}
          {allowTables ? (
            <ToolButton label="Insertar tabla" disabled={disabled} onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
              <Table2 aria-hidden="true" />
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
                    <ChevronDown data-icon="inline-end" aria-hidden="true" />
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
            <MenuTooltip label={variablesLabel}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={variablesLabel} disabled={disabled}>
                    <Braces aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="max-h-72 overflow-y-auto">
                  {(variableGroups ?? [{ label: "Datos del sistema", keys: variables.map((variable) => variable.key) }]).map((group) => {
                    const items = variables.filter((variable) => group.keys.includes(variable.key))
                    return items.length ? (
                      <DropdownMenuGroup key={group.label}>
                        <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
                        {items.map((variable) => (
                          <DropdownMenuItem key={variable.key} onSelect={() => insertVariable(variable.key)}>
                            {variable.label}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuGroup>
                    ) : null
                  })}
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
            <Plus data-icon="inline-start" aria-hidden="true" />
            Agregar fila
          </Button>
        </div>
      ) : null}
      {offered ? <OptionsButton options={bankOptions} focused={focused} onPick={pickBankOption} onReturn={() => editor?.commands.focus()} /> : null}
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
