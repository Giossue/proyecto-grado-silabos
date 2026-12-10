"use client"

import type { ChainedCommands } from "@tiptap/core"
import { EditorContent, useEditor } from "@tiptap/react"
import { AlignCenter, AlignLeft, AlignRight, Bold, ChevronDown, Columns3, Italic, PaintBucket, Rows3, TableCellsMerge, TableCellsSplit, type LucideIcon } from "lucide-react"
import { useEffect, useId, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react"
import { TemplateGridCell } from "@/components/domain/configuration/TemplateGridCell"
import { useGridFormula } from "@/components/domain/configuration/TemplateGridFormula"
import { TemplateGridRulers } from "@/components/domain/configuration/TemplateGridRulers"
import { cellAnswer, cellAuto, chosenCells, chosenRow, GRID_COLUMNS, GRID_ROWS, gridExtensions, gridSize, gridTable, newTableKey, setCellAnswer, setCellAuto, setCellText, setRowRepeat, setTableRepeat, tableRepeat } from "@/components/domain/configuration/templateGrid"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldLabel } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { DOCUMENT_COLORS, paintCell, type DocumentCellColor } from "@/lib/documentPalette"
import { bookCells } from "@/lib/tableBooks"
import { cn } from "@/lib/utils"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import "./TemplateFormGrid.css"

type TemplateFormGridProps = {
  table: DocumentNode
  label: string
  editable: boolean
  onTableChange: (table: DocumentNode) => void
  onUndo: () => void
  onRedo: () => void
}

type Command = (chain: ChainedCommands) => ChainedCommands
type MenuItem = { label: string; apply: Command; disabled?: boolean; icon?: ReactNode; separated?: boolean }

const CELL_COLORS: Array<{ label: string; value: string | null; text: string | null; bold: boolean | null }> = [
  { label: "Sin color", value: null, text: null, bold: null },
  { label: "Celeste claro", value: DOCUMENT_COLORS.lightBlue, text: null, bold: null },
  { label: "Celeste", value: DOCUMENT_COLORS.headerBlue, text: null, bold: null },
  { label: "Azul con letra blanca", value: DOCUMENT_COLORS.tableHeader, text: DOCUMENT_COLORS.paper, bold: null },
]
const keepFocus = (event: MouseEvent): void => event.preventDefault()
const alignment = (value: string): Command => (chain) => chain.setCellAttribute("textAlign", value)
const documentOf = (table: DocumentNode): DocumentNode => ({ type: "doc", content: [table] })

function GridMenu({ label, icon: Icon, items, disabled, onChoose }: { label: string; icon: LucideIcon; items: MenuItem[]; disabled: boolean; onChoose: (command: Command) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" disabled={disabled} onMouseDown={keepFocus}>
          <Icon data-icon="inline-start" aria-hidden="true" />
          {label}
          <ChevronDown data-icon="inline-end" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" onCloseAutoFocus={(event) => event.preventDefault()}>
        <DropdownMenuGroup>
          {items.map((item) => (
            <DropdownMenuItem key={item.label} disabled={item.disabled} onSelect={() => onChoose(item.apply)}>
              {item.icon}
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Divider() {
  return <Separator orientation="vertical" className="mx-0.5 data-[orientation=vertical]:h-5" />
}

export function TemplateFormGrid({ table, label, editable, onTableChange, onUndo, onRedo }: TemplateFormGridProps) {
  const id = useId()
  const [touched, setTouched] = useState(false)
  const [setup] = useState(() => ({
    content: documentOf(table),
    extensions: gridExtensions(),
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": `Tabla de «${label}»`, spellcheck: "true", lang: "es" }, handleDrop: () => true },
  }))
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editable,
    ...setup,
    onUpdate: ({ editor: current }) => onTableChange(gridTable(current)),
  })

  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.isEditable !== editable) editor.setEditable(editable, false)
  }, [editor, editable])

  useEffect(() => {
    if (!editor || editor.isDestroyed || JSON.stringify(gridTable(editor)) === JSON.stringify(table)) return
    editor.commands.setContent(documentOf(table), { emitUpdate: false })
  }, [editor, table])

  const ready = editable && editor !== null && !editor.isDestroyed
  const formula = useGridFormula(ready ? editor : null)
  const run = (command: Command): void => {
    if (ready) command(editor.chain().focus()).run()
  }
  const can = (command: Command): boolean => ready && command(editor.can().chain() as ChainedCommands).run()
  const routeHistory = (event: KeyboardEvent<HTMLDivElement>): void => {
    const key = event.key.toLowerCase()
    if (!(event.ctrlKey || event.metaKey) || event.altKey || (key !== "z" && key !== "y") || !(event.target instanceof Element) || !event.target.closest(".ProseMirror")) return
    event.preventDefault()
    event.stopPropagation()
    if (key === "y" || event.shiftKey) onRedo()
    else onUndo()
  }

  const pressKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target instanceof Element && event.target.closest(".ProseMirror")) formula.onKey(event)
    routeHistory(event)
  }

  const cells = ready ? chosenCells(editor.state) : []
  const row = ready ? chosenRow(editor.state) : null
  const repeated = editor !== null && !editor.isDestroyed && tableRepeat(editor.state) !== null
  const size = ready ? gridSize(editor.state) : { rows: 0, columns: 0 }
  const rows: MenuItem[] = [
    { label: "Agregar arriba", apply: (chain) => chain.addRowBefore(), disabled: size.rows >= GRID_ROWS },
    { label: "Agregar abajo", apply: (chain) => chain.addRowAfter(), disabled: size.rows >= GRID_ROWS },
    { label: "Quitar", apply: (chain) => chain.deleteRow(), disabled: size.rows <= 1 },
  ]
  const columns: MenuItem[] = [
    { label: "Agregar a la izquierda", apply: (chain) => chain.addColumnBefore(), disabled: size.columns >= GRID_COLUMNS },
    { label: "Agregar a la derecha", apply: (chain) => chain.addColumnAfter(), disabled: size.columns >= GRID_COLUMNS },
    { label: "Quitar", apply: (chain) => chain.deleteColumn(), disabled: size.columns <= 1 },
  ]
  const alignments: MenuItem[] = [
    { label: "Izquierda", apply: alignment("left"), icon: <AlignLeft aria-hidden="true" /> },
    { label: "Centro", apply: alignment("center"), icon: <AlignCenter aria-hidden="true" /> },
    { label: "Derecha", apply: alignment("right"), icon: <AlignRight aria-hidden="true" /> },
  ]
  const colors: MenuItem[] = CELL_COLORS.map((color) => ({
    label: color.label,
    apply: (chain) => paintCell(chain, color as DocumentCellColor),
    icon: <span className="size-4 rounded-sm border" style={{ backgroundColor: color.value ?? undefined }} aria-hidden="true" />,
  }))
  const marks = [
    { name: "bold", label: "Negrita", icon: Bold, apply: (chain: ChainedCommands) => chain.toggleBold() },
    { name: "italic", label: "Cursiva", icon: Italic, apply: (chain: ChainedCommands) => chain.toggleItalic() },
  ]

  return (
    <div className="template-grid flex min-w-0 flex-col gap-3" data-grid data-touched={touched || undefined} data-repeat={repeated || undefined} data-editor-ui-surface="" onFocusCapture={() => setTouched(true)} onKeyDownCapture={pressKey}>
      <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Herramientas de la tabla">
        <Button type="button" variant="ghost" size="sm" disabled={!can((chain) => chain.mergeCells())} onMouseDown={keepFocus} onClick={() => run((chain) => chain.mergeCells())}>
          <TableCellsMerge data-icon="inline-start" aria-hidden="true" />
          Combinar
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={!can((chain) => chain.splitCell())} onMouseDown={keepFocus} onClick={() => run((chain) => chain.splitCell())}>
          <TableCellsSplit data-icon="inline-start" aria-hidden="true" />
          Dividir
        </Button>
        <Divider />
        <GridMenu label="Fila" icon={Rows3} items={rows} disabled={!ready} onChoose={run} />
        <GridMenu label="Columna" icon={Columns3} items={columns} disabled={!ready} onChoose={run} />
        <Divider />
        {marks.map((mark) => (
          <IconTooltip key={mark.name} label={mark.label}>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={mark.label} aria-pressed={ready && editor.isActive(mark.name)} disabled={!ready} className={cn(ready && editor.isActive(mark.name) && "bg-accent text-accent-foreground")} onMouseDown={keepFocus} onClick={() => run(mark.apply)}>
              <mark.icon aria-hidden="true" />
            </Button>
          </IconTooltip>
        ))}
        <GridMenu label="Alinear" icon={AlignLeft} items={alignments} disabled={!ready} onChoose={run} />
        <GridMenu label="Color" icon={PaintBucket} items={colors} disabled={!ready} onChoose={run} />
      </div>
      <div className="template-grid__sheet">
        {editor && !editor.isDestroyed ? <TemplateGridRulers editor={editor} marked={touched} /> : null}
        <EditorContent editor={editor} />
      </div>
      {formula.menu}
      {touched && cells.length > 0 ? (
        <TemplateGridCell
          answer={cellAnswer(cells[0]!.node)}
          auto={cellAuto(cells[0]!.node)}
          typing={formula.typing}
          count={cells.length}
          row={row}
          hasBooks={row?.repeat ? bookCells(gridTable(editor!), row.repeat).length > 0 : false}
          disabled={!ready}
          onText={() => {
            setCellText(editor!)
            editor!.commands.focus()
          }}
          onAnswer={(attrsOf) => setCellAnswer(editor!, attrsOf)}
          onAuto={(auto) => setCellAuto(editor!, auto)}
          onRepeat={(repeat) => setRowRepeat(editor!, repeat)}
        />
      ) : (
        <p className="text-sm text-muted-foreground" data-grid-hint>Pulse una celda para escribir en ella o elegir qué lleva</p>
      )}
      <Field orientation="horizontal" className="w-fit">
        <Switch id={id} checked={repeated} disabled={!ready} data-grid-table-repeat onCheckedChange={(on) => setTableRepeat(editor!, on ? { id: newTableKey() } : null)} />
        <FieldLabel htmlFor={id}>El docente puede agregar más tablas como esta</FieldLabel>
      </Field>
    </div>
  )
}
