"use client"

import type { ChainedCommands } from "@tiptap/core"
import { isInTable, selectedRect } from "@tiptap/pm/tables"
import { EditorContent, useEditor } from "@tiptap/react"
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, ChevronDown, Columns3, Rows3, TableCellsMerge, TableCellsSplit, type LucideIcon } from "lucide-react"
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react"
import { TemplateGridCell } from "@/components/domain/configuration/TemplateGridCell"
import { useGridFormula } from "@/components/domain/configuration/TemplateGridFormula"
import { TemplateGridRulers, useGridEdges } from "@/components/domain/configuration/TemplateGridRulers"
import { alignCells, cellAnswer, cellAuto, checkCells, chosenCells, chosenRow, GRID_COLUMNS, GRID_ROWS, gridExtensions, gridSize, gridTable, plainTable, setCellAnswer, setCellAuto, setCellText, selectLine, setRowRepeat, type CellAlign, type ChosenCell } from "@/components/domain/configuration/templateGrid"
import { useFocusWithin } from "@/components/domain/syllabus/OptionsButton"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { bookCells } from "@silabos/shared/lib/tableBooks"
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
type MenuItem = { label: string; apply: Command; disabled?: boolean }

const ALIGNS: { label: string; align: CellAlign; icon: LucideIcon }[] = [
  { label: "Izquierda", align: "left", icon: AlignLeft },
  { label: "Centro", align: "center", icon: AlignCenter },
  { label: "Derecha", align: "right", icon: AlignRight },
  { label: "Justificado", align: "justify", icon: AlignJustify },
]

const alignOf = (cells: ChosenCell[]): CellAlign | null => {
  const found = [...new Set(cells.map(({ node }) => (typeof node.attrs.textAlign === "string" ? node.attrs.textAlign : "left")))]
  return found.length === 1 ? (found[0] as CellAlign) : null
}

function AlignMenu({ value, disabled, onChoose }: { value: CellAlign | null; disabled: boolean; onChoose: (align: CellAlign) => void }) {
  const Icon = ALIGNS.find((item) => item.align === value)?.icon ?? AlignLeft
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" disabled={disabled} data-align={value ?? "mixed"} onMouseDown={keepFocus}>
          <Icon data-icon="inline-start" aria-hidden="true" />
          Alinear
          <ChevronDown data-icon="inline-end" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" onCloseAutoFocus={(event) => event.preventDefault()}>
        <DropdownMenuRadioGroup value={value ?? ""} onValueChange={(align) => onChoose(align as CellAlign)}>
          {ALIGNS.map(({ label, align }) => (
            <DropdownMenuRadioItem key={align} value={align}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const keepFocus = (event: MouseEvent): void => event.preventDefault()
const documentOf = (table: DocumentNode): DocumentNode => ({ type: "doc", content: [plainTable(table)] })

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
  const sheet = useRef<HTMLDivElement>(null)
  const { focused, focusProps } = useFocusWithin()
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
    if (!editor || editor.isDestroyed || JSON.stringify(gridTable(editor)) === JSON.stringify(plainTable(table))) return
    editor.commands.setContent(documentOf(table), { emitUpdate: false })
  }, [editor, table])

  const ready = editable && editor !== null && !editor.isDestroyed
  const edges = useGridEdges(editor, sheet)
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
  const chosen = ready && touched && isInTable(editor.state) ? selectedRect(editor.state) : null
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

  return (
    <div className="template-grid flex min-w-0 flex-col gap-3" data-grid data-touched={touched || undefined} {...focusProps} onFocusCapture={() => setTouched(true)} onKeyDownCapture={pressKey}>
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
        <AlignMenu value={ready && isInTable(editor.state) ? alignOf(chosenCells(editor.state)) : null} disabled={!ready} onChoose={(align) => run((chain) => chain.command(alignCells(align)))} />
        {formula.typing ? <p className="ml-auto text-sm text-muted-foreground" data-grid-formula-typing>Pulse las celdas que quiere sumar y luego Enter</p> : null}
      </div>
      <div ref={sheet} className="template-grid__sheet">
        <TemplateGridRulers
          edges={edges}
          chosen={chosen}
          onChoose={
            ready
              ? (axis, index) => {
                  setTouched(true)
                  selectLine(editor, axis, index)
                }
              : undefined
          }
        />
        <EditorContent editor={editor} />
        {chosen && cells.length > 0 ? (
          <TemplateGridCell
            answer={cellAnswer(cells[0]!.node)}
            auto={cellAuto(cells[0]!.node)}
            count={cells.length}
            row={row}
            hasBooks={row?.repeat ? bookCells(gridTable(editor!), row.repeat).length > 0 : false}
            disabled={!ready}
            place={{ top: edges.rows[chosen.top] ?? 0, right: edges.columns[chosen.right] ?? 0 }}
            focused={focused}
            onReturn={() => editor!.commands.focus()}
            onText={() => setCellText(editor!)}
            onAnswer={(attrsOf) => setCellAnswer(editor!, attrsOf)}
            onAuto={(auto) => setCellAuto(editor!, auto)}
            onRepeat={(repeat) => setRowRepeat(editor!, repeat)}
            checkCells={checkCells(editor!, cells[0]!.pos)}
          />
        ) : null}
      </div>
      {formula.menu}
    </div>
  )
}
