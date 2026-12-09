"use client"

import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, ChevronRight, CircleAlert, Copy, Ellipsis, Eye, EyeOff, Plus, Redo2, Save, Trash2, Undo2 } from "lucide-react"
import { useEffect, useEffectEvent, useId, useImperativeHandle, useMemo, useRef, useState, type DragEvent, type ReactNode, type Ref } from "react"
import type { TemplateDraftPayload, TemplateField, TemplatePayload, TemplateSectionPayload } from "@/api/template"
import { TemplateFormCard } from "@/components/domain/configuration/TemplateFormCard"
import { formVariables, TemplateFormDataButton } from "@/components/domain/configuration/TemplateFormData"
import { TemplateFormDesignButton } from "@/components/domain/configuration/TemplateFormDesign"
import { TemplateFormDragHandle } from "@/components/domain/configuration/TemplateFormDragHandle"
import { TemplateFormMoreMenu } from "@/components/domain/configuration/TemplateFormMoreMenu"
import { TemplateFormPreview } from "@/components/domain/configuration/TemplateFormPreview"
import { TemplateFormToolbar } from "@/components/domain/configuration/TemplateFormToolbar"
import { TemplateImpactDialog } from "@/components/domain/configuration/TemplateImpactDialog"
import { draftProblemsByTarget, problemCount, type DraftProblem } from "@/components/domain/configuration/templateDraftProblems"
import { dropMarkFor, sameMark, type DragItem, type DropMark } from "@/components/domain/configuration/templateFormDrag"
import { changedSections, sectionSummary, type FormCard } from "@/components/domain/configuration/templateFormModel"
import { useStableCallback } from "@/components/domain/configuration/useStableCallback"
import { useTemplateDraft, type TemplateDraft, type TemplateSaveStatus } from "@/components/domain/configuration/useTemplateDraft"
import { UnsavedChangesDialog } from "@/components/domain/UnsavedChangesDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { templateRuntime } from "@/lib/blocks/runtime"
import { withStyleDraft } from "@/lib/documentLayout"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { templateEditorState } from "@/state/templateEditor"

type Template = NonNullable<TemplatePayload["template"]>
type Selection = { kind: "section" | "field"; id: string }
type Place = { sectionId: string; index: number }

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
  onDirty?: (value: boolean) => void
  onLeave?: () => void
  teacherAction?: ReactNode
  notice?: ReactNode
  replacement?: ReactNode
  ref?: Ref<TemplateFormBuilderHandle>
}

const STATUS: Record<TemplateSaveStatus, string> = { unsaved: "Cambios sin guardar", saving: "Guardando…", saved: "Guardado" }
const TOOLBAR_PLACE = "mt-2 lg:absolute lg:top-0 lg:left-full lg:mt-0 lg:ml-3"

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
  autoFocus: boolean
  open: boolean
  contentId: string
  hiddenProblems: number
  dropBelow: boolean
  handle: ReactNode
  toolbar?: ReactNode
  onToggle: () => void
  onSelect: () => void
  onCreated: (id: string) => void
  onRemoved: () => void
}

function SectionCard({ draft, section, index, count, problems, selected, autoFocus, open, contentId, hiddenProblems, dropBelow, handle, toolbar, onToggle, onSelect, onCreated, onRemoved }: SectionCardProps) {
  const id = useId()
  const editable = draft.editable
  const duplicate = (): void => {
    const created = draft.duplicateSection(section.id)
    if (created) onCreated(created)
  }
  const remove = (): void => {
    draft.removeSection(section.id)
    onRemoved()
  }

  return (
    <div data-section-card={section.id} data-selected={selected || undefined} className="relative" onPointerDown={onSelect} onFocusCapture={onSelect}>
      <span className="inline-block rounded-t-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">Sección {index + 1} de {count}</span>
      <section
        aria-label={`Sección ${section.title.trim() || index + 1}`}
        className={cn("flex min-w-0 flex-col gap-4 rounded-lg rounded-tl-none border border-t-4 border-t-primary border-l-4 bg-card p-4 shadow-xs sm:p-6", selected ? "border-l-primary" : "border-l-transparent", problems.length > 0 && "ring-1 ring-destructive/60")}
      >
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-1">
            {handle}
            <Input
              value={section.title}
              aria-label="Título de la sección"
              placeholder="Sección sin título"
              maxLength={180}
              autoFocus={autoFocus}
              disabled={!editable}
              className="min-w-0 flex-1 text-base font-medium"
              data-section-title
              onChange={(event) => draft.renameSection(section.id, event.target.value)}
            />
            <Button type="button" variant="ghost" size="sm" aria-expanded={open} aria-controls={contentId} data-section-toggle onClick={onToggle}>
              {open ? <ChevronDown data-icon="inline-start" aria-hidden="true" /> : <ChevronRight data-icon="inline-start" aria-hidden="true" />}
              {open ? "Plegar" : "Desplegar"}
            </Button>
          </div>
          {open ? null : (
            <p className="text-sm text-muted-foreground" data-section-summary>
              {sectionSummary(section)}
              {hiddenProblems ? <span className="text-destructive-text"> · {problemCount(hiddenProblems)}</span> : null}
            </p>
          )}
        </div>
        <ProblemList problems={problems} target={section.id} />
        <div className="flex flex-wrap items-center justify-end gap-1 border-t pt-3">
          <Field orientation="horizontal" className="mr-auto w-fit">
            <Switch id={`${id}-landscape`} checked={section.orientation === "landscape"} disabled={!editable} onCheckedChange={() => draft.toggleOrientation(section.id)} />
            <FieldLabel htmlFor={`${id}-landscape`}>Hoja horizontal</FieldLabel>
          </Field>
          <Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={duplicate}>
            <Copy data-icon="inline-start" aria-hidden="true" />
            Duplicar
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={remove}>
            <Trash2 data-icon="inline-start" aria-hidden="true" />
            Eliminar
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="sm" disabled={!editable} data-section-more>
                <Ellipsis data-icon="inline-start" aria-hidden="true" />
                Más
              </Button>
            </DropdownMenuTrigger>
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
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </section>
      {dropBelow ? <DropLine at="bottom" /> : null}
      {toolbar}
    </div>
  )
}

export function TemplateFormBuilder({ template, processLock = null, logos, variables, blockDesigns, presets, onChanged, onDirty, onLeave, teacherAction, notice, replacement, ref }: TemplateFormBuilderProps) {
  const locked = Boolean(processLock)
  const [chosen, setChosen] = useState<Selection | null>(null)
  const [institutionLogo, setInstitutionLogo] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(template.sections.slice(0, 1).map((section) => section.id)))
  const [dragging, setDragging] = useState<DragItem | null>(null)
  const [dropMark, setDropMark] = useState<DropMark | null>(null)
  const contentPrefix = `form-section-${useId().replace(/[^\w-]/g, "")}`
  const justSaved = useRef(false)
  const lastDirty = useRef(false)

  const draft = useTemplateDraft({
    template,
    locked,
    onSaved: () => {
      justSaved.current = true
      onChanged?.()
    },
  })
  const { sections, editing, editable, previewing, previewLoading, busy, dirty, problems, status } = draft
  const grouped = draftProblemsByTarget(problems)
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
  const toggleSection = (sectionId: string): void => {
    setOpened((current) => {
      const next = new Set(current)
      if (!next.delete(sectionId)) next.add(sectionId)
      return next
    })
  }

  const fieldPlace = (id: string): { section: TemplateSectionPayload; sectionIndex: number; index: number } | null => {
    for (const [sectionIndex, section] of sections.entries()) {
      const index = section.fields.findIndex((field) => field.id === id)
      if (index >= 0) return { section, sectionIndex, index }
    }
    return null
  }
  const exists = (selection: Selection): boolean => (selection.kind === "section" ? sections.some((section) => section.id === selection.id) : fieldPlace(selection.id) !== null)
  const selection: Selection | null = chosen && exists(chosen) ? chosen : sections[0] ? { kind: "section", id: sections[0].id } : null

  const select = (next: Selection): void => {
    if (chosen?.kind !== next.kind || chosen.id !== next.id) setChosen(next)
    reveal(next.kind === "section" ? undefined : fieldPlace(next.id)?.section.id)
  }
  const focusOn = (next: Selection): void => {
    setChosen(next)
    setFocusId(next.id)
  }
  const placeAfterSelection = (): Place | null => {
    if (selection?.kind === "field") {
      const place = fieldPlace(selection.id)
      if (place) return { sectionId: place.section.id, index: place.index + 1 }
    }
    if (selection?.kind === "section") return { sectionId: selection.id, index: 0 }
    const last = sections.at(-1)
    return last ? { sectionId: last.id, index: last.fields.length } : null
  }
  const addField = (fixed: boolean): void => {
    const place = placeAfterSelection()
    if (!place || !editable) return
    const created = draft.addField(place.sectionId, place.index, fixed ? { quien_llena: "institucional" } : undefined)
    if (!created) return
    focusOn({ kind: "field", id: created })
  }
  const addSection = (): void => {
    if (!editable) return
    const current = selection?.kind === "field" ? fieldPlace(selection.id)?.sectionIndex : sections.findIndex((section) => section.id === selection?.id)
    const created = draft.addSection(current === undefined || current < 0 ? sections.length : current + 1)
    focusOn({ kind: "section", id: created })
  }
  const undoLatest = useStableCallback((): void => draft.undo())
  const removed = (message: string): void => {
    toast.success(message, { action: { label: "Deshacer", onClick: () => undoLatest() } })
  }
  const removedCard = (card: FormCard): void => removed(card.kind === "pregunta" ? "Pregunta eliminada" : "Campo eliminado")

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
  const showFirstProblem = (): void => {
    const first = problems.find((problem) => problem.target !== "general") ?? problems[0]
    if (!first) return
    if (previewing) draft.closePreview()
    const selector = first.target === "field" ? `[data-field-card="${first.id}"]` : first.target === "section" ? `[data-section-card="${first.id}"]` : "[data-form-problems=general]"
    if (first.id) select({ kind: first.target === "section" ? "section" : "field", id: first.id })
    if (first.target === "section") reveal(first.id)
    setTimeout(() => document.querySelector<HTMLElement>(selector)?.scrollIntoView({ block: "center" }), 0)
  }

  const startDrag = (event: DragEvent, item: DragItem): void => {
    if (!editable) {
      event.preventDefault()
      return
    }
    setDragging(item)
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move"
      event.dataTransfer.setData("application/x-template-item", item.id)
    }
  }
  const endDrag = (): void => {
    setDragging(null)
    setDropMark(null)
  }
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

  const afterSave = useEffectEvent((): void => {
    if (!justSaved.current || draft.editing || draft.awaitingReload) return
    justSaved.current = false
    if (onLeave) onLeave()
    else draft.start()
  })
  useEffect(() => {
    afterSave()
  }, [template, editing])

  useEffect(() => {
    templateEditorState.setOpen(editing)
  }, [editing])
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
      if (dirty) void draft.save()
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

  const toolbar = (
    <TemplateFormToolbar className={TOOLBAR_PLACE} disabled={!editable} onAddQuestion={() => addField(false)} onAddText={() => addField(true)} onAddSection={addSection} />
  )
  const cardField = (section: TemplateSectionPayload, field: TemplateField, index: number): ReactNode => {
    const selected = selection?.kind === "field" && selection.id === field.id
    return (
      <TemplateFormCard
        key={field.id}
        draft={draft}
        section={section}
        field={field}
        index={index}
        sections={sections}
        problems={grouped.fields[field.id] ?? []}
        selected={selected}
        autoFocus={focusId === field.id}
        toolbar={selected ? toolbar : undefined}
        handle={<TemplateFormDragHandle label={field.label.trim() ? `Arrastrar para mover «${field.label.trim()}»` : "Arrastrar para mover esta tarjeta"} disabled={!editable} onDragStart={(event) => startDrag(event, { kind: "field", id: field.id })} onDragEnd={endDrag} />}
        designs={blockDesigns}
        variables={variables}
        presets={presets}
        onSelect={() => select({ kind: "field", id: field.id })}
        onCreated={(id) => focusOn({ kind: "field", id })}
        onRemoved={removedCard}
      />
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4" role="region" aria-label="Constructor de la plantilla en tarjetas" data-form-builder>
      <div data-form-topbar className="sticky top-0 z-30 -mx-4 -mt-4 flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 sm:-mx-6 sm:-mt-6 sm:px-6">
        <Button type="button" variant="ghost" size="sm" data-tour="template-back" onClick={leave}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Volver
        </Button>
        <Input value={draft.title} aria-label="Título del documento" maxLength={180} disabled={!editable} className="h-8 w-full min-w-48 sm:w-80" onChange={(event) => draft.setDocumentTitle(event.target.value)} />
        <span data-save-status aria-live="polite" className="text-sm text-muted-foreground">{STATUS[status]}</span>
        <span className="flex-1" />
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Acciones de la plantilla">
          {problems.length ? (
            <Button type="button" variant="ghost" size="sm" className="text-destructive-text hover:text-destructive-text" data-problems onClick={showFirstProblem}>
              <CircleAlert data-icon="inline-start" aria-hidden="true" />
              {problemCount(problems.length)}
            </Button>
          ) : null}
          <Button type="button" variant="ghost" size="sm" disabled={!editable || !draft.canUndo} onClick={draft.undo}>
            <Undo2 data-icon="inline-start" aria-hidden="true" />
            Deshacer
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={!editable || !draft.canRedo} onClick={draft.redo}>
            <Redo2 data-icon="inline-start" aria-hidden="true" />
            Rehacer
          </Button>
          <TemplateFormDataButton draft={draft} presets={presets} onGoTo={(id) => select({ kind: "field", id })} />
          <TemplateFormDesignButton draft={draft} options={template.layoutOptions} logos={logos} onLogoChange={logoChanged} />
          <TemplateFormMoreMenu draft={draft} locked={locked} onChanged={onChanged} onLeave={onLeave} />
          <Button type="button" variant={previewing ? "secondary" : "outline"} size="sm" aria-pressed={previewing} disabled={!editing || busy || previewLoading} data-tour="template-preview" onClick={() => void draft.togglePreview()}>
            {previewLoading ? <Spinner data-icon="inline-start" /> : previewing ? <EyeOff data-icon="inline-start" aria-hidden="true" /> : <Eye data-icon="inline-start" aria-hidden="true" />}
            {previewing ? "Volver a editar" : "Vista previa"}
          </Button>
          {teacherAction}
          <Button type="button" size="sm" disabled={busy || !dirty} data-tour="template-save" onClick={() => void draft.save()}>
            {busy ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
            Guardar
          </Button>
        </div>
      </div>
      {notice}
      {draft.error ? (
        <Alert variant="destructive" role="alert" className="mx-auto w-full max-w-3xl">
          <AlertDescription>{draft.error}</AlertDescription>
        </Alert>
      ) : null}

      {replacement ? (
        replacement
      ) : previewing ? (
        <TemplateFormPreview sections={draft.shownSections} title={draft.title} style={style} layout={draft.layout} logos={logos && institutionLogo ? { ...logos, institution: institutionLogo } : logos} variables={formVariables(draft, variables)} />
      ) : (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3" data-tour="template-cards" onDragOver={dragOver} onDrop={dropDragged}>
          <ProblemList problems={grouped.general} target="general" />
          {draft.shownSections.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border bg-card py-10 text-sm text-muted-foreground">
              <p>La plantilla no tiene secciones</p>
              <Button type="button" variant="outline" disabled={!editable} onClick={addSection}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Agregar sección
              </Button>
            </div>
          ) : null}
          {draft.shownSections.map((section, sectionIndex) => {
            const selected = selection?.kind === "section" && selection.id === section.id
            const open = isOpen(section.id)
            const count = draft.shownSections.length
            const last = section.fields.length
            const contentId = `${contentPrefix}-${sectionIndex}`
            const hiddenProblems = section.fields.reduce((total, field) => total + (grouped.fields[field.id]?.length ?? 0), grouped.sections[section.id]?.length ?? 0)
            return (
              <div key={section.id} className="relative flex min-w-0 flex-col gap-3" data-form-section={section.id}>
                {sectionMarked(sectionIndex) ? <DropLine at="top" /> : null}
                {sectionIndex === count - 1 && sectionMarked(count) ? <DropLine at="bottom" /> : null}
                <SectionCard
                  draft={draft}
                  section={section}
                  index={sectionIndex}
                  count={count}
                  problems={grouped.sections[section.id] ?? []}
                  selected={selected}
                  autoFocus={focusId === section.id}
                  open={open}
                  contentId={contentId}
                  hiddenProblems={hiddenProblems}
                  dropBelow={(!open || last === 0) && fieldMarked(section.id, last)}
                  handle={<TemplateFormDragHandle label={`Arrastrar para mover la sección «${section.title.trim() || sectionIndex + 1}»`} disabled={!editable} onDragStart={(event) => startDrag(event, { kind: "section", id: section.id })} onDragEnd={endDrag} />}
                  toolbar={selected ? toolbar : undefined}
                  onToggle={() => toggleSection(section.id)}
                  onSelect={() => select({ kind: "section", id: section.id })}
                  onCreated={(id) => focusOn({ kind: "section", id })}
                  onRemoved={() => removed("Sección eliminada")}
                />
                <div id={contentId} hidden={!open || last === 0} className={cn("flex min-w-0 flex-col gap-3", (!open || last === 0) && "hidden")} data-section-body>
                  {section.fields.map((field, index) => (
                    <div key={field.id} className="relative min-w-0">
                      {fieldMarked(section.id, index) ? <DropLine at="top" /> : null}
                      {index === last - 1 && fieldMarked(section.id, last) ? <DropLine at="bottom" /> : null}
                      {cardField(section, field, index)}
                    </div>
                  ))}
                </div>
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
