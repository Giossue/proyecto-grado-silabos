"use client"

import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, CircleAlert, Ellipsis, Eye, EyeOff, Plus, Redo2, Rows2, Save, Trash2, Undo2 } from "lucide-react"
import { memo, useEffect, useEffectEvent, useId, useImperativeHandle, useMemo, useRef, useState, type ComponentProps, type DragEvent, type ReactNode, type Ref } from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { TemplateDraftPayload, TemplateFormParts, TemplatePayload, TemplateSectionPayload } from "@/api/template"
import type { WordEditorHandle } from "@/components/domain/configuration/TemplateWordEditor"
import { TemplateFormCard } from "@/components/domain/configuration/TemplateFormCard"
import { formVariables } from "@/components/domain/configuration/TemplateFormData"
import { TemplateFormDocumentSettings } from "@/components/domain/configuration/TemplateFormDocumentSettings"
import { TemplateFormDragHandle } from "@/components/domain/configuration/TemplateFormDragHandle"
import { TemplateFormPreview } from "@/components/domain/configuration/TemplateFormPreview"
import { TemplateDocumentEditor, templateDocumentKey, templateFormKey } from "@/components/domain/configuration/TemplateDocumentEditor"
import { TemplateImpactDialog } from "@/components/domain/configuration/TemplateImpactDialog"
import { draftProblemsByTarget, problemCount, type DraftProblem } from "@/components/domain/configuration/templateDraftProblems"
import { dropMarkFor, sameMark, type DragItem, type DropMark } from "@/components/domain/configuration/templateFormDrag"
import { changedSections, type FormCard } from "@/components/domain/configuration/templateFormModel"
import { WORD_TOOLBAR_ID } from "@/components/domain/configuration/templateWordFields"
import { useStableCallback } from "@/components/domain/configuration/useStableCallback"
import { useTemplateDraft, type TemplateDraft, type TemplateSaveStatus } from "@/components/domain/configuration/useTemplateDraft"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { UnsavedChangesDialog } from "@/components/domain/UnsavedChangesDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { templateRuntime } from "@/lib/blocks/runtime"
import { withStyleDraft } from "@/lib/documentLayout"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { templateEditorState } from "@/state/templateEditor"

type Template = NonNullable<TemplatePayload["template"]>
type Selection = { kind: "section" | "field"; id: string }

const NO_PROBLEMS: DraftProblem[] = []

export type TemplateFormBuilderHandle = {
  askEdit: () => void
  leave: () => void
  payload: () => TemplateDraftPayload
}

type TemplateFormBuilderProps = {
  template: Template
  processLock?: string | null
  logos?: TemplatePayload["logos"]
  variables?: TemplatePayload["variables"]
  blockDesigns?: TemplatePayload["blockDesigns"]
  presets?: TemplatePayload["presets"]
  onChanged?: () => void
  loadedAt?: number
  onDirty?: (value: boolean) => void
  onLeave?: () => void
  teacherAction?: ReactNode
  notice?: ReactNode
  replacement?: ReactNode
  ref?: Ref<TemplateFormBuilderHandle>
}

const STATUS: Record<TemplateSaveStatus, string> = { unsaved: "Cambios sin guardar", saving: "Guardando…", saved: "Guardado" }

function DropLine({ at }: { at: "top" | "bottom" }) {
  return <span data-drop-mark aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-primary", at === "top" ? "-top-2" : "-bottom-2")} />
}

function ProblemList({ problems, target }: { problems: DraftProblem[]; target: string }) {
  if (!problems.length) return null
  return (
    <ul className="flex flex-col gap-1 text-sm text-destructive-text" data-form-problems={target}>
      {problems.map((problem, index) => (
        <li key={index} className="flex items-start gap-1" data-problem>
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {problem.message}
        </li>
      ))}
    </ul>
  )
}

type SectionCardProps = {
  draft: TemplateDraft
  section: TemplateSectionPayload
  index: number
  count: number
  problems: DraftProblem[]
  selected: boolean
  current: boolean
  autoFocus: boolean
  open: boolean
  contentId: string
  hiddenProblems: number
  dropBelow: boolean
  onToggle: (sectionId: string) => void
  onSelect: (selection: Selection) => void
  onRemoved: (message: string) => void
  onAddSection: (afterId: string) => void
  onDragStart: (event: DragEvent, item: DragItem) => void
  onDragEnd: () => void
}

// Memoized with id-based callbacks: folding or selecting one section leaves the other sections untouched.
const SectionCard = memo(function SectionCard({ draft, section, index, count, problems, selected, current, autoFocus, open, contentId, hiddenProblems, dropBelow, onToggle, onSelect, onRemoved, onAddSection, onDragStart, onDragEnd }: SectionCardProps) {
  const editable = draft.editable
  const choose = (): void => onSelect({ kind: "section", id: section.id })
  const remove = (): void => {
    draft.removeSection(section.id)
    onRemoved("Sección eliminada")
  }

  return (
    <div data-section-card={section.id} data-selected={selected || undefined} data-current={current || undefined} className="relative" onPointerDown={choose} onFocusCapture={choose}>
      <div className={cn("inline-flex items-center gap-1 rounded-t-md py-0.5 pr-3 pl-1 text-xs font-medium", current ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")} data-section-tab>
        <TemplateFormDragHandle
          label={`Arrastrar para mover la sección «${section.title.trim() || index + 1}»`}
          disabled={!editable}
          className={cn("size-6", current && "text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground")}
          onDragStart={(event) => onDragStart(event, { kind: "section", id: section.id })}
          onDragEnd={onDragEnd}
        />
        <span data-section-number>Sección {index + 1}</span>
      </div>
      <section
        aria-label={`Sección ${section.title.trim() || index + 1}`}
        className={cn("relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-lg border bg-card p-4 shadow-xs sm:p-6", selected && "before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary", (problems.length > 0 || (!open && hiddenProblems > 0)) && "ring-1 ring-destructive/60")}
      >
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-1">
            <Input
              value={section.title}
              aria-label="Título de la sección"
              placeholder="Escriba el nombre de la sección"
              maxLength={180}
              autoFocus={autoFocus}
              disabled={!editable}
              required
              aria-invalid={section.title.trim() === "" || undefined}
              className="min-w-0 flex-1 text-base font-medium"
              data-section-title
              onChange={(event) => draft.renameSection(section.id, event.target.value)}
            />
            <span aria-hidden="true" className="-ml-0.5 self-start text-base leading-none text-destructive-text" title="Obligatorio">*</span>
            <IconTooltip label={open ? "Plegar" : "Desplegar"}>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={open ? "Plegar" : "Desplegar"} aria-expanded={open} aria-controls={contentId} data-section-toggle onClick={() => onToggle(section.id)}>
                <ChevronDown className={cn("transition-transform", open && "rotate-180")} aria-hidden="true" />
              </Button>
            </IconTooltip>
            <DropdownMenu>
              <IconTooltip label="Más opciones de la sección">
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Más opciones de la sección" disabled={!editable} data-section-more>
                    <Ellipsis aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
              </IconTooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuGroup>
                  <DropdownMenuItem disabled={index === 0} onSelect={() => draft.moveSection(index, -1)}>
                    <ArrowUp aria-hidden="true" />
                    Subir la sección
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={index === count - 1} onSelect={() => draft.moveSection(index, 1)}>
                    <ArrowDown aria-hidden="true" />
                    Bajar la sección
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={remove}>
                  <Trash2 aria-hidden="true" />
                  Eliminar la sección
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <ProblemList problems={problems} target={section.id} />
      </section>
      {dropBelow ? <DropLine at="bottom" /> : null}
      {selected ? (
        <div data-section-aside className="absolute top-8 right-full mr-3 w-max rounded-lg border bg-card p-1 shadow-sm max-lg:hidden">
          <Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={() => onAddSection(section.id)}>
            <Rows2 data-icon="inline-start" aria-hidden="true" />
            Agregar sección
          </Button>
        </div>
      ) : null}
    </div>
  )
})

type SectionAddMenuProps = {
  sectionId: string
  title: string
  disabled: boolean
  onAddField: (sectionId: string, fixed: boolean) => void
  onAddSection: (afterId: string) => void
}

const SectionAddMenu = memo(function SectionAddMenu({ sectionId, title, disabled, onAddField }: SectionAddMenuProps) {
  const onAddQuestion = (): void => onAddField(sectionId, false)

  return (
    <Button type="button" variant="ghost" size="sm" className="self-start text-muted-foreground" aria-label={`Agregar una pregunta a «${title}»`} disabled={disabled} data-section-add onClick={onAddQuestion}>
      <Plus data-icon="inline-start" aria-hidden="true" />
      Agregar
    </Button>
  )
})

type FieldCardProps = Omit<ComponentProps<typeof TemplateFormCard>, "handle" | "onSelect" | "onCreated"> & {
  onSelect: (selection: Selection) => void
  onCreated: (selection: Selection) => void
  onDragStart: (event: DragEvent, item: DragItem) => void
  onDragEnd: () => void
}

// Memoized with id-based callbacks and a steady draft: a card renders again only when something it shows changes.
const FieldCard = memo(function FieldCard({ draft, field, onSelect, onCreated, onDragStart, onDragEnd, ...props }: FieldCardProps) {
  const label = field.label.trim()
  return (
    <TemplateFormCard
      {...props}
      draft={draft}
      field={field}
      handle={<TemplateFormDragHandle label={label ? `Arrastrar para mover «${label}»` : "Arrastrar para mover esta tarjeta"} disabled={!draft.editable} className={cn("size-6", props.selected && "text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground")} onDragStart={(event) => onDragStart(event, { kind: "field", id: field.id })} onDragEnd={onDragEnd} />}
      onSelect={() => onSelect({ kind: "field", id: field.id })}
      onCreated={(id) => onCreated({ kind: "field", id })}
    />
  )
})

const sameValue = (left: unknown, right: unknown): boolean =>
  Object.is(left, right) ||
  (typeof left === "function" && typeof right === "function") ||
  (Array.isArray(left) && Array.isArray(right) && left.length === right.length && left.every((item, index) => Object.is(item, right[index])))

// The draft object is new on every render. Cards and sections receive the last draft whose shown values
// (state, derived flags, template and lock) are all unchanged, so memoized children skip work that changes
// nothing, while their functions still act on the same state the newest draft holds. The builder's own
// callbacks (onSaved) are never reached from cards or sections.
function useSteadyDraft(draft: TemplateDraft, template: Template, locked: boolean): TemplateDraft {
  const [kept, setKept] = useState({ draft, template, locked })
  const same = kept.template === template && kept.locked === locked && (Object.keys(draft) as (keyof TemplateDraft)[]).every((key) => sameValue(kept.draft[key], draft[key]))
  if (same) return kept.draft
  setKept({ draft, template, locked })
  return draft
}

type BuilderView = "formulario" | "documento"
const VIEWS: Array<{ value: BuilderView; label: string }> = [
  { value: "formulario", label: "Formulario" },
  { value: "documento", label: "Documento" },
]

export function TemplateFormBuilder({ template, loadedAt, processLock = null, logos, variables, blockDesigns, presets, onChanged, onDirty, onLeave, teacherAction, notice, replacement, ref }: TemplateFormBuilderProps) {
  const locked = Boolean(processLock)
  const [view, setView] = useState<BuilderView>("formulario")
  const [documentOpened, setDocumentOpened] = useState(false)
  const wordEditor = useRef<WordEditorHandle>(null)
  const exported = useRef<Blob | null>(null)
  const [chosen, setChosen] = useState<Selection | null>(null)
  const [institutionLogo, setInstitutionLogo] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(template.sections.slice(0, 1).map((section) => section.id)))
  const [dragging, setDragging] = useState<DragItem | null>(null)
  const [dropMark, setDropMark] = useState<DropMark | null>(null)
  const contentPrefix = `form-section-${useId().replace(/[^\w-]/g, "")}`
  const justSaved = useRef(false)
  const queryClient = useQueryClient()
  const lastDirty = useRef(false)

  const draft = useTemplateDraft({
    template,
    loadedAt,
    locked,
    onSaved: () => {
      justSaved.current = true
      if (exported.current) {
        queryClient.setQueryData(templateDocumentKey(template.id), exported.current)
        queryClient.setQueryData<TemplateFormParts>(templateFormKey(template.id), (old) => (old ? { ...old, tiene_documento: true } : old))
        exported.current = null
      }
      onChanged?.()
    },
    exportDocument: async () => {
      exported.current = (await wordEditor.current?.exportDocument()) ?? null
      return exported.current
    },
  })
  const { sections, editing, editable, previewing, previewLoading, busy, dirty, problems, status } = draft
  const steady = useSteadyDraft(draft, template, locked)
  const grouped = useMemo(() => draftProblemsByTarget(problems), [problems])
  const style = useMemo(() => withStyleDraft(templateRuntime().definition?.document ?? null, draft.style), [draft.style])
  const [seenSections, setSeenSections] = useState(sections)
  if (seenSections !== sections) {
    setSeenSections(sections)
    const changed = changedSections(seenSections, sections).filter((id) => !opened.has(id))
    if (changed.length) setOpened(new Set([...opened, ...changed]))
  }
  const isOpen = (sectionId: string): boolean => opened.has(sectionId)
  const reveal = (sectionId: string | undefined): void => {
    if (sectionId) setOpened((current) => (current.has(sectionId) ? current : new Set([...current, sectionId])))
  }
  const toggleSection = useStableCallback((sectionId: string): void => {
    setOpened((current) => {
      const next = new Set(current)
      if (!next.delete(sectionId)) next.add(sectionId)
      return next
    })
  })

  const fieldPlace = (id: string): { section: TemplateSectionPayload; sectionIndex: number; index: number } | null => {
    for (const [sectionIndex, section] of sections.entries()) {
      const index = section.fields.findIndex((field) => field.id === id)
      if (index >= 0) return { section, sectionIndex, index }
    }
    return null
  }
  const exists = (selection: Selection): boolean => (selection.kind === "section" ? sections.some((section) => section.id === selection.id) : fieldPlace(selection.id) !== null)
  const selection: Selection | null = chosen && exists(chosen) ? chosen : sections[0] ? { kind: "section", id: sections[0].id } : null

  const select = useStableCallback((next: Selection): void => {
    if (chosen?.kind !== next.kind || chosen.id !== next.id) setChosen(next)
    reveal(next.kind === "section" ? undefined : fieldPlace(next.id)?.section.id)
  })
  const focusOn = useStableCallback((next: Selection): void => {
    setChosen(next)
    setFocusId(next.id)
  })
  const addField = useStableCallback((sectionId: string, fixed: boolean): void => {
    const section = sections.find((item) => item.id === sectionId)
    if (!section || !editable) return
    const created = draft.addField(section.id, section.fields.length, fixed ? { quien_llena: "institucional" } : undefined)
    if (!created) return
    focusOn({ kind: "field", id: created })
  })
  const addSection = useStableCallback((afterId?: string): void => {
    if (!editable) return
    const index = sections.findIndex((section) => section.id === afterId)
    const created = draft.addSection(index < 0 ? sections.length : index + 1)
    focusOn({ kind: "section", id: created })
  })
  const undoLatest = useStableCallback((): void => draft.undo())
  const removed = useStableCallback((message: string): void => {
    toast.success(message, { action: { label: "Deshacer", onClick: () => undoLatest() } })
  })
  const removedCard = useStableCallback((card: FormCard): void => removed(card.kind === "pregunta" ? "Pregunta eliminada" : "Campo eliminado"))

  const leave = (): void => {
    if (dirty) setLeaveOpen(true)
    else {
      draft.cancel()
      onLeave?.()
    }
  }
  const discardAndLeave = (): void => {
    setLeaveOpen(false)
    draft.cancel()
    onLeave?.()
  }
  /** Names of sections and questions, and a help text once added, are required: saving stops at the first empty one. */
  const saveChecked = (): void => {
    for (const section of draft.shownSections) {
      if (section.title.trim() === "") {
        toast.error("Escriba el nombre de la sección")
        select({ kind: "section", id: section.id })
        reveal(section.id)
        setTimeout(() => document.querySelector<HTMLElement>(`[data-section-card="${section.id}"] [data-section-title]`)?.focus(), 0)
        return
      }
      const empty = section.fields.find((field) => field.label.trim() === "" || (typeof field.help === "string" && field.help !== "" && field.help.trim() === ""))
      if (empty) {
        toast.error(empty.label.trim() === "" ? "Escriba el nombre de la pregunta" : "Escriba la ayuda para el docente")
        select({ kind: "field", id: empty.id })
        setTimeout(() => document.querySelector<HTMLElement>(`[data-field-card="${empty.id}"] ${empty.label.trim() === "" ? "[data-card-name]" : "[data-card-help]"}`)?.focus(), 0)
        return
      }
    }
    void draft.save()
  }
  const showFirstProblem = (): void => {
    const first = problems.find((problem) => problem.target !== "general") ?? problems[0]
    if (!first) return
    if (previewing) draft.closePreview()
    const selector = first.target === "field" ? `[data-field-card="${first.id}"]` : first.target === "section" ? `[data-section-card="${first.id}"]` : "[data-form-problems=general]"
    if (first.id) select({ kind: first.target === "section" ? "section" : "field", id: first.id })
    if (first.target === "section") reveal(first.id)
    setTimeout(() => document.querySelector<HTMLElement>(selector)?.scrollIntoView({ block: "center" }), 0)
  }

  const startDrag = useStableCallback((event: DragEvent, item: DragItem): void => {
    if (!editable) {
      event.preventDefault()
      return
    }
    setDragging(item)
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move"
      event.dataTransfer.setData("application/x-template-item", item.id)
    }
  })
  const endDrag = useStableCallback((): void => {
    setDragging(null)
    setDropMark(null)
  })
  const markAt = (event: DragEvent): DropMark | null => dropMarkFor({ target: event.target, clientY: event.clientY }, dragging, sections, isOpen, dropMark)
  const dragOver = (event: DragEvent): void => {
    const mark = markAt(event)
    if (!mark) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move"
    if (!sameMark(mark, dropMark)) setDropMark(mark)
  }
  const dropDragged = (event: DragEvent): void => {
    const mark = markAt(event) ?? dropMark
    if (!dragging || !mark) return
    event.preventDefault()
    if (dragging.kind === "field" && mark.kind === "field") draft.moveFieldTo(dragging.id, mark.sectionId, mark.index)
    if (dragging.kind === "section" && mark.kind === "section") draft.moveSectionTo(dragging.id, mark.index)
    setChosen(dragging)
    endDrag()
  }
  const fieldMarked = (sectionId: string, index: number): boolean => dropMark?.kind === "field" && dropMark.sectionId === sectionId && dropMark.index === index
  const sectionMarked = (index: number): boolean => dropMark?.kind === "section" && dropMark.index === index

  const logoChanged = (logo: string): void => {
    setInstitutionLogo(logo)
    onChanged?.()
  }

  useImperativeHandle(ref, () => ({ askEdit: () => draft.start(), leave, payload: draft.payload }))

  const begin = useEffectEvent((): void => {
    if (!locked && !draft.editing) draft.start()
  })
  useEffect(() => {
    begin()
  }, [])

  useEffect(() => {
    templateEditorState.setOpen(editing || draft.awaitingReload || justSaved.current)
  }, [editing, draft.awaitingReload])

  const afterSave = useEffectEvent((): void => {
    if (!justSaved.current || draft.editing || draft.awaitingReload) return
    justSaved.current = false
    draft.start()
  })
  useEffect(() => {
    afterSave()
  }, [template, editing, draft.awaitingReload])
  useEffect(() => () => templateEditorState.setOpen(false), [])

  useEffect(() => {
    if (dirty === lastDirty.current) return
    lastDirty.current = dirty
    onDirty?.(dirty)
  }, [dirty, onDirty])

  const onKeyDown = useEffectEvent((event: KeyboardEvent): void => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented) return
    const key = event.key.toLowerCase()
    if (key === "s") {
      event.preventDefault()
      if (dirty) saveChecked()
      return
    }
    if (key !== "z" && key !== "y") return
    const target = event.target
    if (target instanceof Element && target.closest('[contenteditable="true"], [role="dialog"], [role="alertdialog"]')) return
    if (!editable) return
    event.preventDefault()
    if (key === "y" || event.shiftKey) draft.redo()
    else draft.undo()
  })
  useEffect(() => {
    const keydown = (event: KeyboardEvent): void => onKeyDown(event)
    document.addEventListener("keydown", keydown)
    return () => document.removeEventListener("keydown", keydown)
  }, [])

  const ribbonShown = documentOpened && view === "documento" && !previewing && !replacement
  const documentView = documentOpened ? (
    <div className={view === "documento" ? undefined : "pointer-events-none fixed top-0 -left-[10000px] w-[1100px]"} aria-hidden={view === "documento" ? undefined : true} inert={view !== "documento"}>
      <TemplateDocumentEditor templateId={template.id} sections={draft.shownSections} variables={variables} disabled={!draft.editable} onChange={draft.markDocumentChanged} editorRef={wordEditor} />
    </div>
  ) : null

  return (
    <div className="flex min-w-0 flex-col gap-4" role="region" aria-label="Constructor de la plantilla en tarjetas" data-form-builder>
      <div data-form-topbar className={cn("sticky top-0 z-30 -mx-4 -mt-4 flex flex-wrap items-center gap-2 border-b bg-background px-4 sm:-mx-6 sm:-mt-6 sm:px-6", ribbonShown ? "py-1.5" : "py-2")}>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" data-tour="template-back" onClick={leave}>
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            Volver
          </Button>
          <IconTooltip label="Deshacer (Ctrl+Z)">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Deshacer" disabled={!editable || !draft.canUndo} onClick={draft.undo}>
              <Undo2 aria-hidden="true" />
            </Button>
          </IconTooltip>
          <IconTooltip label="Rehacer (Ctrl+Y)">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Rehacer" disabled={!editable || !draft.canRedo} onClick={draft.redo}>
              <Redo2 aria-hidden="true" />
            </Button>
          </IconTooltip>
          <span data-save-status aria-live="polite" className="sr-only">{STATUS[status]}</span>
        </div>
        {documentOpened ? <div id={WORD_TOOLBAR_ID} data-word-toolbar className={ribbonShown ? "min-w-0 flex-1 [&_.superdoc-toolbar]:bg-transparent! [&_.superdoc-toolbar]:py-0! [&_.sd-toolbar-item-ctn:has(>.toolbar-separator):has(+.sd-toolbar-item-ctn:empty)]:hidden" : "hidden"} /> : null}
        <div className="ml-auto flex flex-wrap items-center gap-1" role="group" aria-label="Acciones de la plantilla">
          {problems.length ? (
            <Button type="button" variant="ghost" size="sm" className="text-destructive-text hover:text-destructive-text" data-problems onClick={showFirstProblem}>
              <CircleAlert data-icon="inline-start" aria-hidden="true" />
              {problemCount(problems.length)}
            </Button>
          ) : null}
          <TemplateFormDocumentSettings draft={draft} presets={presets} options={template.layoutOptions} logos={logos} onLogoChange={logoChanged} onGoTo={(id) => select({ kind: "field", id })} />
          <Button type="button" variant={previewing ? "secondary" : "outline"} size="sm" aria-pressed={previewing} disabled={!editing || busy || previewLoading} data-tour="template-preview" onClick={() => void draft.togglePreview()}>
            {previewLoading ? <Spinner data-icon="inline-start" /> : previewing ? <EyeOff data-icon="inline-start" aria-hidden="true" /> : <Eye data-icon="inline-start" aria-hidden="true" />}
            {previewing ? "Volver a editar" : "Vista previa"}
          </Button>
          {teacherAction}
          <Button type="button" size="sm" disabled={busy || !dirty} data-tour="template-save" onClick={saveChecked}>
            {busy ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
            Guardar
          </Button>
        </div>
      </div>
      {notice}
      {draft.error ? (
        <Alert variant="destructive" role="alert" className="mx-auto w-full max-w-5xl">
          <AlertDescription>{draft.error}</AlertDescription>
        </Alert>
      ) : null}

      {replacement ? (
        replacement
      ) : previewing ? (
        <TemplateFormPreview sections={draft.shownSections} title={draft.title} style={style} layout={draft.layout} logos={logos && institutionLogo ? { ...logos, institution: institutionLogo } : logos} variables={formVariables(draft, variables)} />
      ) : (
        <div className={cn("mx-auto flex w-full flex-col gap-6", view === "documento" ? "max-w-none" : "max-w-5xl")} data-tour="template-cards" onDragOver={dragOver} onDrop={dropDragged}>
          <div className="flex justify-center" role="tablist" aria-label="Parte de la plantilla" data-builder-views>
            <div className="inline-flex rounded-lg bg-muted p-1">
              {VIEWS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={view === item.value}
                  data-builder-view={item.value}
                  className={cn("rounded-md px-4 py-1.5 text-sm font-medium transition-interactive", view === item.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
                  onClick={() => {
                    setView(item.value)
                    if (item.value === "documento") setDocumentOpened(true)
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <ProblemList problems={grouped.general} target="general" />
          {draft.shownSections.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border bg-card py-10 text-sm text-muted-foreground">
              <p>La plantilla no tiene secciones</p>
              <Button type="button" variant="outline" disabled={!editable} onClick={() => addSection()}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Agregar sección
              </Button>
            </div>
          ) : null}
          {documentView}
          {view === "documento" ? null : draft.shownSections.map((section, sectionIndex) => {
            const selected = selection?.kind === "section" && selection.id === section.id
            const current = selected || (selection?.kind === "field" && fieldPlace(selection.id)?.section.id === section.id)
            const open = isOpen(section.id)
            const count = draft.shownSections.length
            const last = section.fields.length
            const contentId = `${contentPrefix}-${sectionIndex}`
            const hiddenProblems = section.fields.reduce((total, field) => total + (grouped.fields[field.id]?.length ?? 0), grouped.sections[section.id]?.length ?? 0)
            const rail = cn("ml-4 border-l-2 pl-4 sm:pl-6", current ? "border-primary/40" : "border-border")
            const adder = open ? <SectionAddMenu sectionId={section.id} title={section.title.trim() || `Sección ${sectionIndex + 1}`} disabled={!editable} onAddField={addField} onAddSection={addSection} /> : null
            return (
              <div key={section.id} className="relative flex min-w-0 flex-col gap-2" data-form-section={section.id}>
                {sectionMarked(sectionIndex) ? <DropLine at="top" /> : null}
                {sectionIndex === count - 1 && sectionMarked(count) ? <DropLine at="bottom" /> : null}
                <SectionCard
                  draft={steady}
                  section={section}
                  index={sectionIndex}
                  count={count}
                  problems={grouped.sections[section.id] ?? NO_PROBLEMS}
                  selected={selected}
                  current={current}
                  autoFocus={focusId === section.id}
                  open={open}
                  contentId={contentId}
                  hiddenProblems={hiddenProblems}
                  dropBelow={(!open || last === 0) && fieldMarked(section.id, last)}
                  onToggle={toggleSection}
                  onSelect={select}
                  onRemoved={removed}
                  onAddSection={addSection}
                  onDragStart={startDrag}
                  onDragEnd={endDrag}
                />
                <div id={contentId} hidden={!open || last === 0} className={cn("flex min-w-0 flex-col gap-3", rail, (!open || last === 0) && "hidden")} data-section-body>
                  {section.fields.map((field, index) => field.quien_llena === "institucional" ? null : (
                    <div key={field.id} className="relative min-w-0">
                      {fieldMarked(section.id, index) ? <DropLine at="top" /> : null}
                      {index === last - 1 && fieldMarked(section.id, last) ? <DropLine at="bottom" /> : null}
                      <FieldCard
                        draft={steady}
                        section={section}
                        field={field}
                        index={index}
                        sections={sections}
                        problems={grouped.fields[field.id] ?? NO_PROBLEMS}
                        selected={selection?.kind === "field" && selection.id === field.id}
                        autoFocus={focusId === field.id}
                        designs={blockDesigns}
                        variables={variables}
                        presets={presets}
                        onSelect={select}
                        onCreated={focusOn}
                        onRemoved={removedCard}
                        onDragStart={startDrag}
                        onDragEnd={endDrag}
                      />
                    </div>
                  ))}
                  {last > 0 ? adder : null}
                </div>
                {last === 0 && adder ? <div className={cn("flex min-w-0", rail)}>{adder}</div> : null}
              </div>
            )
          })}
        </div>
      )}

      <TemplateImpactDialog impact={draft.impact} onConfirm={draft.confirmImpact} onCancel={draft.dismissImpact} />
      <UnsavedChangesDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        title="Hay cambios sin guardar"
        description="Los cambios de la plantilla no se guardaron. Si vuelve, los perderá"
        discardLabel="Volver y descartar cambios"
        onContinue={() => setLeaveOpen(false)}
        onDiscard={discardAndLeave}
      />
    </div>
  )
}
