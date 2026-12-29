"use client"

import { ArrowLeft, ArrowUpDown, ChevronDown, CircleAlert, CirclePlus, Ellipsis, Plus, Rows3, Save, Trash2 } from "lucide-react"
import { Fragment, memo, useEffect, useEffectEvent, useId, useImperativeHandle, useMemo, useRef, useState, type ComponentProps, type ReactNode, type Ref } from "react"
import { createPortal } from "react-dom"
import { useQueryClient } from "@tanstack/react-query"
import type { TemplateDraftPayload, TemplateFormParts, TemplatePayload, TemplateSectionPayload } from "@/api/template"
import type { WordEditorHandle } from "@/components/domain/configuration/TemplateWordEditor"
import { TemplateOfficeBack } from "@/components/domain/configuration/TemplateOfficeBack"
import type { OfficeBack } from "@/components/domain/configuration/templateOfficeBar"
import { TemplateFormCard } from "@/components/domain/configuration/TemplateFormCard"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { Fold } from "@/components/domain/Fold"
import { FORM_LABEL } from "@/components/domain/configuration/templateFormLabel"
import { blockEnd, movedBlock, nestingOf, numberOf } from "@/components/domain/configuration/templateFormNesting"
import { countInDocument, documentQuestionsKey, useDocumentQuestions } from "@/components/domain/configuration/templateDocumentQuestions"
import { TemplateFormMoveButtons } from "@/components/domain/configuration/TemplateFormMoveButtons"
import { TemplateDocumentEditor } from "@/components/domain/configuration/TemplateDocumentEditor"
import { templatePdfKey } from "@/components/domain/configuration/TemplateDocumentPdf"
import { TemplateBankImpactDialog } from "@/components/domain/configuration/TemplateBankImpactDialog"
import { TemplateRemoveDialog } from "@/components/domain/configuration/TemplateRemoveDialog"
import { draftProblemsByTarget, problemCount, type DraftProblem } from "@/components/domain/configuration/templateDraftProblems"
import { changedSections } from "@/components/domain/configuration/templateFormModel"
import { useStableCallback } from "@/components/domain/configuration/useStableCallback"
import { useTemplateDraft, type TemplateDraft, type TemplateSaveStatus } from "@/components/domain/configuration/useTemplateDraft"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { UnsavedChangesDialog } from "@/components/domain/UnsavedChangesDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { TemplateSectionOrderDialog } from "@/components/domain/configuration/TemplateSectionOrderDialog"
import { TEMPLATE_COLUMN } from "@/components/domain/configuration/templateColumn"
import { templateEditorState } from "@/state/templateEditor"
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"

type Template = NonNullable<TemplatePayload["template"]>
type Selection = { kind: "section" | "field"; id: string }

const NO_PROBLEMS: DraftProblem[] = []

export type TemplateFormBuilderHandle = {
  askEdit: () => void
  leave: (to?: string) => void
  payload: () => TemplateDraftPayload
  form: () => TemplateForm
  save: () => void
}

type TemplateFormBuilderProps = {
  template: Template
  processLock?: string | null
  logos?: TemplatePayload["logos"]
  variables?: TemplatePayload["variables"]
  onChanged?: () => void
  loadedAt?: number
  onDirty?: (value: boolean) => void
  onLeave?: (to?: string) => void
  teacherAction?: ReactNode
  notice?: ReactNode
  view?: BuilderView
  ref?: Ref<TemplateFormBuilderHandle>
}

const STATUS: Record<TemplateSaveStatus, string> = { unsaved: "Cambios sin guardar", saving: "Guardando…", saved: "Guardado" }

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
  documentQuestions: readonly string[]
  onToggle: (sectionId: string) => void
  onSelect: (selection: Selection) => void
  onRemoved: (message: string) => void
  onAddSection: (afterId: string) => void
}

// Memoized with id-based callbacks: folding or selecting one section leaves the other sections untouched.
const SectionCard = memo(function SectionCard({ draft, section, index, count, problems, selected, current, autoFocus, open, contentId, hiddenProblems, documentQuestions, onToggle, onSelect, onRemoved, onAddSection }: SectionCardProps) {
  const editable = draft.editable
  const titleId = useId()
  const [removing, setRemoving] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [descriptionOpen, setDescriptionOpen] = useState(autoFocus)
  const descriptionShown = descriptionOpen || Boolean(section.description)
  const toggleDescription = (shown: boolean): void => {
    setDescriptionOpen(shown)
    if (!shown && section.description) draft.setSectionDescription(section.id, undefined)
  }
  const choose = (): void => onSelect({ kind: "section", id: section.id })
  const remove = (): void => {
    draft.removeSection(section.id)
    onRemoved("Sección eliminada")
  }

  return (
    <div data-section-card={section.id} data-selected={selected || undefined} data-current={current || undefined} className="relative" onPointerDown={choose} onFocusCapture={choose}>
      <div className={cn("relative z-10 -mb-px flex w-fit items-center gap-1 rounded-t-md py-0.5 pr-3 pl-1 text-xs font-medium", current ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")} data-section-tab>
        <TemplateFormMoveButtons name={`la sección «${section.title.trim() || index + 1}»`} disabled={!editable} inverted={current} first={index === 0} last={index === count - 1} onMove={(direction) => draft.moveSection(index, direction)} />
        <span data-section-number>Sección {index + 1} de {count}</span>
      </div>
      <section
        aria-label={`Sección ${section.title.trim() || index + 1}`}
        className={cn("relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-lg rounded-tl-none border bg-card p-4 shadow-xs sm:p-6", selected && "border-l-primary before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary", (problems.length > 0 || (!open && hiddenProblems > 0)) && "ring-1 ring-destructive/60")}
      >
        <div className="flex min-w-0 flex-col gap-1">
          <FieldLabel htmlFor={titleId} required className={FORM_LABEL}>Nombre de la sección</FieldLabel>
          <div className="flex min-w-0 items-center gap-1">
            <Input
              id={titleId}
              value={section.title}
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
            <IconTooltip label={open ? "Contraer" : "Desplegar"}>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={open ? "Contraer" : "Desplegar"} aria-expanded={open} aria-controls={contentId} data-section-toggle onClick={() => onToggle(section.id)}>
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
                <DropdownMenuCheckboxItem checked={descriptionShown} data-section-description-toggle onCheckedChange={toggleDescription}>
                  Descripción
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem checked={section.ai_reads !== false} data-section-ai onCheckedChange={(reads) => draft.setSectionAiReads(section.id, reads)}>
                  La IA puede leerla
                </DropdownMenuCheckboxItem>
                {count > 1 ? (
                  <DropdownMenuItem data-section-reorder onSelect={() => setOrdering(true)}>
                    <ArrowUpDown aria-hidden="true" />
                    Reordenar las secciones
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}>
                  <Trash2 aria-hidden="true" />
                  Eliminar la sección
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {descriptionShown ? (
          <div className="flex min-w-0 flex-col gap-1">
            <FieldLabel htmlFor={`${titleId}-description`} className={FORM_LABEL}>Descripción</FieldLabel>
            <Input
              id={`${titleId}-description`}
              value={section.description ?? ""}
              placeholder="Escriba una descripción"
              maxLength={300}
              disabled={!editable}
              className="min-w-0 rounded-none border-0 border-b bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
              data-section-description
              onChange={(event) => draft.setSectionDescription(section.id, event.target.value)}
            />
          </div>
        ) : null}
        <ProblemList problems={problems} target={section.id} />
      </section>
      <TemplateSectionOrderDialog open={ordering} sections={draft.shownSections} onOpenChange={setOrdering} onSave={draft.reorderSections} />
      <TemplateRemoveDialog open={removing} onOpenChange={setRemoving} what="la sección" name={section.title.trim()} questions={section.fields.length} inDocument={countInDocument(section.fields, documentQuestions)} onConfirm={remove} />
      {selected ? (
        <div data-section-aside className="absolute top-[31px] left-full ml-3 w-max rounded-lg border bg-card p-1 shadow-sm max-lg:hidden">
          <IconTooltip label="Agregar sección" side="right">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Agregar sección después de esta" disabled={!editable} onClick={() => onAddSection(section.id)}>
              <Rows3 aria-hidden="true" />
            </Button>
          </IconTooltip>
        </div>
      ) : null}
    </div>
  )
})

type SectionAddButtonProps = {
  sectionId: string
  title: string
  disabled: boolean
  onAddField: (sectionId: string) => void
}

const SectionAddButton = memo(function SectionAddButton({ sectionId, title, disabled, onAddField }: SectionAddButtonProps) {
  return (
    <Button type="button" variant="outline" size="sm" className="self-start text-muted-foreground" aria-label={`Agregar una pregunta a «${title}»`} disabled={disabled} data-section-add onClick={() => onAddField(sectionId)}>
      <Plus data-icon="inline-start" aria-hidden="true" />
      Agregar
    </Button>
  )
})

type FieldBarProps = {
  sectionId: string
  fieldId: string
  disabled: boolean
  onAddField: (sectionId: string, fieldId: string) => void
  onAddSection: (sectionId: string) => void
}

const FieldBar = memo(function FieldBar({ sectionId, fieldId, disabled, onAddField, onAddSection }: FieldBarProps) {
  return (
    <div data-card-bar role="toolbar" aria-label="Agregar" className="absolute top-[31px] left-full ml-3 flex w-max flex-col gap-0.5 rounded-lg border bg-card p-1 shadow-sm max-lg:hidden">
      <IconTooltip label="Agregar pregunta" side="right">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Agregar pregunta después de esta" disabled={disabled} data-card-bar-question onClick={() => onAddField(sectionId, fieldId)}>
          <CirclePlus aria-hidden="true" />
        </Button>
      </IconTooltip>
      <IconTooltip label="Agregar sección" side="right">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Agregar sección después de esta" disabled={disabled} data-card-bar-section onClick={() => onAddSection(sectionId)}>
          <Rows3 aria-hidden="true" />
        </Button>
      </IconTooltip>
    </div>
  )
})

const InsertBetween = memo(function InsertBetween({ sectionId, index, disabled, onInsert }: { sectionId: string; index: number; disabled: boolean; onInsert: (sectionId: string, index: number) => void }) {
  return (
    <div className="hidden justify-center max-lg:flex" data-card-insert-row>
      <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Agregar una pregunta aquí" disabled={disabled} data-card-insert onClick={() => onInsert(sectionId, index)}>
        <Plus aria-hidden="true" />
      </Button>
    </div>
  )
})

type FieldCardProps = Omit<ComponentProps<typeof TemplateFormCard>, "handle" | "number" | "onSelect" | "onCreated"> & {
  index: number
  sections: TemplateSectionPayload[]
  onSelect: (selection: Selection) => void
  onCreated: (selection: Selection) => void
}

// Memoized with id-based callbacks and a steady draft: a card renders again only when something it shows changes.
const FieldCard = memo(function FieldCard({ draft, section, field, index, sections, onSelect, onCreated, ...props }: FieldCardProps) {
  const label = field.label.trim()
  const nested = nestingOf(section.fields, index) > 0
  return (
    <TemplateFormCard
      {...props}
      draft={draft}
      section={section}
      field={field}
      number={numberOf(section.fields, field)}
      handle={
        <TemplateFormMoveButtons
          name={label ? `«${label}»` : "esta pregunta"}
          disabled={!draft.editable}
          inverted={props.selected}
          first={movedBlock(section.fields, index, -1) === null}
          last={movedBlock(section.fields, index, 1) === null}
          onMove={(direction) => draft.moveField(section.id, index, direction)}
          sections={nested ? [] : sections.filter((item) => item.id !== section.id)}
          onMoveTo={(target) => draft.moveFieldTo(field.id, target.id, target.fields.length)}
        />
      }
      onSelect={() => onSelect({ kind: "field", id: field.id })}
      onCreated={(id) => onCreated({ kind: "field", id })}
    />
  )
})

function NestedField({ depth, current, children }: { depth: number; current: boolean; children: ReactNode }) {
  return (
    <div className="relative min-w-0 [--nest:calc(var(--spacing)*4+2px)] sm:[--nest:calc(var(--spacing)*6+2px)]" style={depth > 0 ? { marginLeft: `calc(${depth} * var(--nest))` } : undefined} data-nested={depth || undefined}>
      {Array.from({ length: depth }, (_, level) => (
        <span key={level} aria-hidden="true" className={cn("absolute -top-3 bottom-0 w-0.5", current ? "bg-primary/40" : "bg-border")} style={{ left: `calc(${level - depth} * var(--nest))` }} data-nest-line />
      ))}
      {children}
    </div>
  )
}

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

export type BuilderView = "formulario" | "documento"

export function TemplateFormBuilder({ template, loadedAt, processLock = null, variables, onChanged, onDirty, onLeave, teacherAction, notice, view = "formulario", ref }: TemplateFormBuilderProps) {
  const locked = Boolean(processLock)
  const [sheetBack, setSheetBack] = useState<OfficeBack>(null)
  const wordEditor = useRef<WordEditorHandle>(null)
  const [chosen, setChosen] = useState<Selection | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [askedRule, setAskedRule] = useState<string | null>(null)
  const unfinishedRules = useRef(new Set<string>())
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  const contentPrefix = `form-section-${useId().replace(/[^\w-]/g, "")}`
  const justSaved = useRef(false)
  const queryClient = useQueryClient()
  const lastDirty = useRef(false)
  const documentQuestions = useDocumentQuestions(template.id, view === "formulario")

  const draft = useTemplateDraft({
    template,
    loadedAt,
    locked,
    onSaved: () => {
      justSaved.current = true
      queryClient.removeQueries({ queryKey: templatePdfKey(template.id) })
      void queryClient.invalidateQueries({ queryKey: documentQuestionsKey(template.id) })
      onChanged?.()
    },
    exportDocument: async () => (await wordEditor.current?.exportDocument()) ?? null,
    documentKey: () => wordEditor.current?.documentKey() ?? null,
  })
  const { sections, editing, editable, busy, dirty, problems, status } = draft
  const steady = useSteadyDraft(draft, template, locked)
  const grouped = useMemo(() => draftProblemsByTarget(problems), [problems])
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
  const INSIDE = '[data-field-card], [data-section-card], [data-card-bar], [data-card-insert-row], [data-form-topbar], [role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"], [data-radix-popper-content-wrapper]'
  const OPEN_LAYER = '[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"], [data-radix-popper-content-wrapper]'
  const closeOnOutside = useEffectEvent((event: PointerEvent): void => {
    if (selection?.kind !== "field" || !(event.target instanceof Element) || event.target.closest(INSIDE) || document.querySelector(OPEN_LAYER)) return
    const place = fieldPlace(selection.id)
    if (place) setChosen({ kind: "section", id: place.section.id })
  })
  useEffect(() => {
    const listener = (event: PointerEvent): void => closeOnOutside(event)
    document.addEventListener("pointerdown", listener)
    return () => document.removeEventListener("pointerdown", listener)
  }, [])
  const focusOn = useStableCallback((next: Selection): void => {
    setChosen(next)
    setFocusId(next.id)
  })
  const addField = useStableCallback((sectionId: string): void => {
    const section = sections.find((item) => item.id === sectionId)
    if (!section || !editable) return
    const created = draft.addField(section.id, section.fields.length)
    if (!created) return
    focusOn({ kind: "field", id: created })
  })
  const addFieldAfter = useStableCallback((sectionId: string, fieldId: string): void => {
    const section = sections.find((item) => item.id === sectionId)
    if (!section || !editable) return
    let root = section.fields.findIndex((field) => field.id === fieldId)
    if (root < 0) return
    while (root > 0 && nestingOf(section.fields, root) > 0) root--
    const created = draft.addField(section.id, blockEnd(section.fields, root))
    if (created) focusOn({ kind: "field", id: created })
  })
  const insertField = useStableCallback((sectionId: string, index: number): void => {
    if (!editable) return
    const created = draft.addField(sectionId, index)
    if (created) focusOn({ kind: "field", id: created })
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
  const removedCard = useStableCallback((): void => removed("Pregunta eliminada"))

  const leaveTo = useRef<string | undefined>(undefined)
  const leaveAt = (to?: string): void => {
    leaveTo.current = to
    if (dirty) setLeaveOpen(true)
    else {
      if (to === undefined) draft.cancel()
      onLeave?.(to)
    }
  }
  const leave = (): void => leaveAt()
  const discardAndLeave = (): void => {
    setLeaveOpen(false)
    if (leaveTo.current === undefined) draft.cancel()
    onLeave?.(leaveTo.current)
  }
  const ruleUnfinished = useStableCallback((fieldId: string, unfinished: boolean): void => {
    if (unfinished) unfinishedRules.current.add(fieldId)
    else if (unfinishedRules.current.delete(fieldId)) setAskedRule((current) => (current === fieldId ? null : current))
  })
  /** Names of sections and questions, a help text once added and a rule once started are required: saving stops at the first one missing. */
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
        toast.error(empty.label.trim() === "" ? "Escriba el nombre de la pregunta" : "Escriba la descripción")
        select({ kind: "field", id: empty.id })
        setTimeout(() => document.querySelector<HTMLElement>(`[data-field-card="${empty.id}"] ${empty.label.trim() === "" ? "[data-card-name]" : "[data-card-help]"}`)?.focus(), 0)
        return
      }
      const halfRule = section.fields.find((field) => unfinishedRules.current.has(field.id))
      if (halfRule) {
        toast.error("Complete la regla de «Mostrar solo si…» o quítela")
        setAskedRule(halfRule.id)
        select({ kind: "field", id: halfRule.id })
        reveal(section.id)
        setTimeout(() => {
          const rules = document.querySelector<HTMLElement>(`[data-field-card="${halfRule.id}"] [data-condition-builder]`)
          ;(rules?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? rules?.querySelector<HTMLElement>("[data-condition-options] button"))?.focus()
        }, 0)
        return
      }
    }
    void draft.save()
  }
  const saveDocument = useStableCallback((): void => {
    draft.markDocumentSaving()
    if (dirty && !busy) saveChecked()
  })
  const showFirstProblem = (): void => {
    const first = problems.find((problem) => problem.target !== "general") ?? problems[0]
    if (!first) return
    const selector = first.target === "field" ? `[data-field-card="${first.id}"]` : first.target === "section" ? `[data-section-card="${first.id}"]` : "[data-form-problems=general]"
    if (first.id) select({ kind: first.target === "section" ? "section" : "field", id: first.id })
    if (first.target === "section") reveal(first.id)
    setTimeout(() => document.querySelector<HTMLElement>(selector)?.scrollIntoView({ block: "center" }), 0)
  }

  useImperativeHandle(ref, () => ({ askEdit: () => draft.start(), leave: leaveAt, payload: draft.payload, form: () => formFromSections(draft.shownSections), save: () => void draft.save() }))

  const begin = useEffectEvent((): void => {
    if (!locked && !draft.editing) draft.start()
  })
  useEffect(() => {
    begin()
  }, [])

  const afterSave = useEffectEvent((): void => {
    if (!justSaved.current || draft.editing || draft.awaitingReload) return
    justSaved.current = false
    draft.start()
  })
  useEffect(() => {
    afterSave()
  }, [template, editing, draft.awaitingReload])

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
    if (!editable || view !== "formulario") return
    event.preventDefault()
    if (key === "y" || event.shiftKey) draft.redo()
    else draft.undo()
  })
  useEffect(() => {
    const keydown = (event: KeyboardEvent): void => onKeyDown(event)
    document.addEventListener("keydown", keydown)
    return () => document.removeEventListener("keydown", keydown)
  }, [])

  const documentShown = view === "documento"
  const fullScreen = documentShown && !notice && !problems.length && sheetBack !== "broken"
  useEffect(() => {
    templateEditorState.setDocumentOpen(documentShown)
    return () => templateEditorState.setDocumentOpen(false)
  }, [documentShown])
  const documentView = view === "documento" ? (
    <div className={fullScreen ? "fixed inset-0 z-10 overflow-hidden bg-background scroll-lock-offset" : documentShown ? "-mx-4 -my-4 sm:-mx-6 sm:-mb-6" : "pointer-events-none fixed top-0 -left-[10000px] w-[1100px] scroll-lock-offset"} aria-hidden={documentShown ? undefined : true} inert={!documentShown} data-document-view>
      <TemplateDocumentEditor templateId={template.id} sections={draft.shownSections} variables={variables} fullHeight={fullScreen} disabled={locked || busy} onChange={draft.markDocumentChanged} onRestore={draft.markDocumentRestored} onSave={saveDocument} onBack={setSheetBack} editorRef={wordEditor} />
    </div>
  ) : null

  return (
    <div className="flex min-w-0 flex-col gap-4" role="region" aria-label="Constructor de la plantilla en tarjetas" data-form-builder>
      <span data-save-status aria-live="polite" className="sr-only">{STATUS[status]}</span>
      {fullScreen ? null : (
        <div data-form-topbar className="sticky -top-3 z-30 max-sm:top-[calc(var(--app-header-height)+var(--app-banner-height,0px)-0.75rem)] max-sm:z-15 -mx-4 -mt-4 bg-background px-4 pt-6 pb-3 sm:-mx-6 sm:-mt-6 sm:px-6">
          <div className={cn(TEMPLATE_COLUMN, "flex flex-wrap items-center justify-between gap-x-4 gap-y-3")}>
            <div className="flex flex-col items-start gap-2">
              <Button type="button" variant="link" className="h-auto px-0" data-tour="template-back" onClick={leave}>
                <ArrowLeft aria-hidden="true" />
                Volver
              </Button>
              <h1 className="text-xl font-semibold text-balance">{documentShown ? "Documento" : "Formulario"}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Acciones de la plantilla">
              {problems.length ? (
                <Button type="button" variant="destructive-outline" data-problems onClick={showFirstProblem}>
                  <CircleAlert data-icon="inline-start" aria-hidden="true" />
                  {problemCount(problems.length)}
                </Button>
              ) : null}
              {view === "documento" ? null : teacherAction}
              {view === "documento" && !draft.error ? null : (
                <Button type="button" disabled={busy || !dirty} data-tour="template-save" onClick={saveChecked}>
                  {busy ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
                  Guardar
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
      {notice}
      {draft.error && !fullScreen ? (
        <Alert variant="destructive" role="alert" className={TEMPLATE_COLUMN}>
          <AlertDescription>{draft.error}</AlertDescription>
        </Alert>
      ) : null}
      <TemplateBankImpactDialog impact={draft.bankImpact} onOpenChange={(open) => (open ? undefined : draft.setBankImpact(null))} onConfirm={() => void draft.save(true)} />

      <div className={cn(TEMPLATE_COLUMN, "flex flex-col gap-6 empty:hidden")} data-tour="template-cards">
        <ProblemList problems={grouped.general} target="general" />
        {view !== "documento" && draft.shownSections.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border bg-card py-10 text-sm text-muted-foreground">
            <p>La plantilla no tiene secciones</p>
            <Button type="button" variant="outline" disabled={!editable} onClick={() => addSection()}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Agregar sección
            </Button>
          </div>
        ) : null}
        {view === "documento" ? null : draft.shownSections.map((section, sectionIndex) => {
          const selected = selection?.kind === "section" && selection.id === section.id
          const current = selected || (selection?.kind === "field" && fieldPlace(selection.id)?.section.id === section.id)
          const open = isOpen(section.id)
          const count = draft.shownSections.length
          const contentId = `${contentPrefix}-${sectionIndex}`
          const hiddenProblems = section.fields.reduce((total, field) => total + (grouped.fields[field.id]?.length ?? 0), grouped.sections[section.id]?.length ?? 0)
          const rail = cn("ml-4 border-l-2 pl-4 sm:pl-6", current ? "border-primary/40" : "border-border")
          return (
            <div key={section.id} className="relative flex min-w-0 flex-col gap-2" data-form-section={section.id}>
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
                documentQuestions={documentQuestions}
                onToggle={toggleSection}
                onSelect={select}
                onRemoved={removed}
                onAddSection={addSection}
              />
              <Fold id={contentId} open={open} className={cn("gap-3 [--fold-gap:--spacing(2)]", rail)} data-section-body>
                {section.fields.map((field, index) => {
                  if (field.quien_llena === "institucional") return null
                  const active = selection?.kind === "field" && selection.id === field.id
                  const closesBlock = index < section.fields.length - 1 && nestingOf(section.fields, index + 1) === 0
                  return (
                    <Fragment key={field.id}>
                      <NestedField depth={nestingOf(section.fields, index)} current={current}>
                        <FieldCard
                          draft={steady}
                          section={section}
                          field={field}
                          index={index}
                          sections={sections}
                          problems={grouped.fields[field.id] ?? NO_PROBLEMS}
                          selected={active}
                          autoFocus={focusId === field.id}
                          variables={variables}
                          ruleAsked={askedRule === field.id}
                          documentQuestions={documentQuestions}
                          onRuleUnfinished={ruleUnfinished}
                          onSelect={select}
                          onCreated={focusOn}
                          onRemoved={removedCard}
                        />
                        {active ? <FieldBar sectionId={section.id} fieldId={field.id} disabled={!editable} onAddField={addFieldAfter} onAddSection={addSection} /> : null}
                      </NestedField>
                      {closesBlock ? <InsertBetween sectionId={section.id} index={index + 1} disabled={!editable} onInsert={insertField} /> : null}
                    </Fragment>
                  )
                })}
                <SectionAddButton sectionId={section.id} title={section.title.trim() || `Sección ${sectionIndex + 1}`} disabled={!editable} onAddField={addField} />
              </Fold>
            </div>
          )
        })}
      </div>
      {documentView}
      {draft.error && fullScreen ? (
        <div className="pointer-events-none fixed inset-x-4 bottom-10 z-20 flex justify-center scroll-lock-offset" data-document-error>
          <Alert variant="destructive" className="pointer-events-auto max-w-2xl shadow-lg">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span className="min-w-0 flex-1 basis-72">{draft.error}</span>
              <Button type="button" variant="outline" size="sm" disabled={busy || !dirty} onClick={saveChecked}>
                <Save data-icon="inline-start" aria-hidden="true" />
                Guardar
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      {fullScreen && sheetBack ? createPortal(<TemplateOfficeBack onBack={leave} />, sheetBack) : null}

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
