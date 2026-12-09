"use client"

import type { ChainedCommands, Editor } from "@tiptap/core"
import { useEditorState } from "@tiptap/react"
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, Braces, Italic, List, ListOrdered, Underline, type LucideIcon } from "lucide-react"
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react"
import type { TemplateField } from "@/api/template"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { variableNode } from "@/components/domain/syllabus/fieldDocumentExtensions"
import { FreeTextEditor, type FreeTextEditorHandle } from "@/components/domain/syllabus/FreeTextEditor"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { DOCUMENT_TEXT_COLORS } from "@/lib/documentPalette"
import { variableCatalog } from "@/lib/templateData"
import { cn } from "@/lib/utils"
import type { DocumentNode, TemplateVariable } from "@silabos/shared/lib/templateDocument"

type TemplateFormTextCardProps = {
  draft: TemplateDraft
  field: TemplateField
  editable: boolean
  variables?: TemplateVariable[]
  autoFocus?: boolean
}

type Chain = (chain: ChainedCommands) => ChainedCommands
type Tool = { label: string; icon: LucideIcon; apply: Chain; active: (editor: Editor) => boolean }

export type CardEditor = {
  editor: Editor | null
  ready: boolean
  run: (command: Chain) => void
  active: (tool: Tool) => boolean
  returnFocus: (event: Event) => void
  attach: (handle: FreeTextEditorHandle | null) => void
  routeHistory: (event: KeyboardEvent<HTMLDivElement>) => void
}

const MARKS: Tool[] = [
  { label: "Negrita", icon: Bold, apply: (chain) => chain.toggleBold(), active: (editor) => editor.isActive("bold") },
  { label: "Cursiva", icon: Italic, apply: (chain) => chain.toggleItalic(), active: (editor) => editor.isActive("italic") },
  { label: "Subrayado", icon: Underline, apply: (chain) => chain.toggleUnderline(), active: (editor) => editor.isActive("underline") },
]
const alignment = (value: string, label: string, icon: LucideIcon): Tool => ({ label, icon, apply: (chain) => chain.setTextAlign(value), active: (editor) => editor.isActive("paragraph", { textAlign: value }) })
const PARAGRAPH: Tool[] = [
  alignment("left", "Alinear a la izquierda", AlignLeft),
  alignment("center", "Centrar", AlignCenter),
  alignment("right", "Alinear a la derecha", AlignRight),
  alignment("justify", "Justificar", AlignJustify),
]
const LISTS: Tool[] = [
  { label: "Lista con viñetas", icon: List, apply: (chain) => chain.toggleBulletList(), active: (editor) => editor.isActive("bulletList") },
  { label: "Lista numerada", icon: ListOrdered, apply: (chain) => chain.toggleOrderedList(), active: (editor) => editor.isActive("orderedList") },
]
const NO_VARIABLES: TemplateVariable[] = []
const HISTORY_KEYS = new Set(["z", "y"])

export const keepFocus = (event: MouseEvent): void => event.preventDefault()

export const cardCatalog = (draft: TemplateDraft, variables: TemplateVariable[]): TemplateVariable[] => (draft.variables ? variableCatalog(draft.variables, variables) : variables)

export function ToolDivider() {
  return <Separator orientation="vertical" className="mx-0.5 data-[orientation=vertical]:h-5" />
}

export function useCardEditor(draft: TemplateDraft, editable: boolean, autoFocus: boolean): CardEditor {
  const [editor, setEditor] = useState<Editor | null>(null)
  const focused = useRef(false)
  useEditorState({ editor, selector: ({ transactionNumber }) => transactionNumber })

  const ready = editable && editor !== null && !editor.isDestroyed
  const run = (command: Chain): void => {
    if (ready) command(editor.chain().focus()).run()
  }
  const active = (tool: Tool): boolean => ready && tool.active(editor)
  const returnFocus = (event: Event): void => {
    event.preventDefault()
    if (ready) editor.commands.focus()
  }
  const attach = useCallback((handle: FreeTextEditorHandle | null): void => setEditor(handle?.editor ?? null), [])
  const routeHistory = (event: KeyboardEvent<HTMLDivElement>): void => {
    const key = event.key.toLowerCase()
    if (!(event.ctrlKey || event.metaKey) || event.altKey || !HISTORY_KEYS.has(key)) return
    event.preventDefault()
    event.stopPropagation()
    if (key === "y" || event.shiftKey) draft.redo()
    else draft.undo()
  }

  useEffect(() => {
    if (!autoFocus || focused.current || !editable || !editor || editor.isDestroyed) return
    focused.current = true
    editor.commands.focus("end")
  }, [autoFocus, editable, editor])

  return { editor, ready, run, active, returnFocus, attach, routeHistory }
}

function ToolButton({ item, tools }: { item: Tool; tools: CardEditor }) {
  const pressed = tools.active(item)
  return (
    <IconTooltip label={item.label}>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={item.label} aria-pressed={pressed} disabled={!tools.ready} className={cn(pressed && "bg-accent text-accent-foreground")} onMouseDown={keepFocus} onClick={() => tools.run(item.apply)}>
        <item.icon aria-hidden="true" />
      </Button>
    </IconTooltip>
  )
}

export function TextFormatTools({ tools }: { tools: CardEditor }) {
  return (
    <>
      {MARKS.map((item) => <ToolButton key={item.label} item={item} tools={tools} />)}
      <MenuTooltip label="Color del texto">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Color del texto" disabled={!tools.ready} onMouseDown={keepFocus}>
              <Baseline aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onCloseAutoFocus={tools.returnFocus}>
            <DropdownMenuGroup>
              {DOCUMENT_TEXT_COLORS.map((color) => (
                <DropdownMenuItem key={color.value} onSelect={() => tools.run((chain) => chain.setColor(color.value))}>
                  <span className="size-3 shrink-0 rounded-full ring-1 ring-border" style={{ backgroundColor: color.value }} aria-hidden="true" />
                  {color.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </MenuTooltip>
      <ToolDivider />
      {PARAGRAPH.map((item) => <ToolButton key={item.label} item={item} tools={tools} />)}
      <ToolDivider />
      {LISTS.map((item) => <ToolButton key={item.label} item={item} tools={tools} />)}
    </>
  )
}

export function SystemDataTool({ tools, catalog }: { tools: CardEditor; catalog: TemplateVariable[] }) {
  return (
    <MenuTooltip label="Insertar un dato que el sistema completa solo">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" disabled={!tools.ready} onMouseDown={keepFocus}>
            <Braces data-icon="inline-start" aria-hidden="true" />
            Dato del sistema
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto" onCloseAutoFocus={tools.returnFocus}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Datos del sistema</DropdownMenuLabel>
            {catalog.map((variable) => (
              <DropdownMenuItem key={variable.key} onSelect={() => tools.run((chain) => chain.insertContent(variableNode(variable)))}>
                {variable.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </MenuTooltip>
  )
}

export function TemplateFormTextCard({ draft, field, editable, variables = NO_VARIABLES, autoFocus = false }: TemplateFormTextCardProps) {
  const tools = useCardEditor(draft, editable, autoFocus)
  const { attach, routeHistory } = tools
  const catalog = cardCatalog(draft, variables)
  const name = field.label.trim()

  return (
    <div className="flex min-w-0 flex-col gap-2" data-form-text={field.id}>
      <div className="flex min-w-0 flex-col rounded-lg border border-input bg-control">
        <div role="toolbar" aria-label="Formato del texto fijo" className="flex flex-wrap items-center gap-0.5 border-b p-1">
          <TextFormatTools tools={tools} />
          {catalog.length ? (
            <>
              <ToolDivider />
              <SystemDataTool tools={tools} catalog={catalog} />
            </>
          ) : null}
        </div>
        <div className="min-w-0 px-3 py-2 text-sm [&_.ProseMirror]:min-h-16" onKeyDownCapture={routeHistory}>
          <FreeTextEditor
            id={`form-text-${field.id}`}
            ref={attach}
            value={field.content}
            label={name ? `Texto fijo de ${name}` : "Texto fijo"}
            blocks="fill"
            disabled={!editable}
            variables={catalog}
            toolbar={false}
            allowTables={false}
            plainPaste
            align
            bare
            onValueChange={(content: DocumentNode) => draft.setFieldContent(field.id, content)}
          />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Se imprime igual en todos los sílabos. El docente no lo cambia.</p>
    </div>
  )
}
