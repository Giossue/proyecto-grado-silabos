"use client"

import { ChevronLeft, ChevronRight, ListPlus, Pencil, Plus, Save, Trash2, TriangleAlert, X } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useId, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react"
import { z } from "zod"
import { ApiError } from "@/api/client"
import { createOptionEntry, deleteOptionEntry, getOptionBank, optionBankKeys, updateOptionEntry, type BankEntry, type NamedOptionEntry, type OptionBank, type OptionSubject, type OptionTarget } from "@/api/option-bank"
import { CardArrow } from "@/components/domain/CardArrow"
import { CheckboxGroup, CheckRow } from "@/components/domain/CheckboxGroup"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogFooter } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { StepProgress } from "@/components/domain/StepProgress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardHeader } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useClientFilter } from "@/composables/useClientFilter"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { SERVER_ERROR, applyApiErrors, fieldMessage, serverMessage, useSchemaForm } from "@/lib/forms"
import { errorMessage, failedQuery } from "@/lib/queryClient"
import { activateRow, cardTitleClass, clickableCardClass, highlightCardClass } from "@/lib/rowActivation"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { OPTION_ENTRY_OPTIONS_MAX, OPTION_NAME_MAX, OPTION_TEXT_MAX } from "@silabos/shared/lib/optionBank"

type OptionBankPanelProps = {
  careerId: string | null
  lockReason: string | null
  addOpen?: boolean
  onAddOpenChange?: (open: boolean) => void
}

type TargetGroup = { title: string; targets: OptionTarget[] }

const EMPTY_TITLE = "Todavía no hay grupos de opciones"
const EMPTY_TEXT = "Cree un grupo, escriba sus opciones y marque dónde las verá el docente."
const NO_ENTRIES: BankEntry[] = []
const NO_TARGETS: OptionTarget[] = []
const SHORT_LABEL = 60
const shortText = (text: string): string => (text.length > SHORT_LABEL ? `${text.slice(0, SHORT_LABEL - 1)}…` : text)

const LONG_OPTION = 800
const cleanOptions = (options: readonly string[]): string[] => [...new Set(options.map((option) => option.trim()).filter((option) => option !== ""))]
const pastedLines = (text: string): string[] =>
  text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line !== "")

const entrySchema = z.object({
  name: z
    .string()
    .transform((name) => name.trim())
    .pipe(z.string().min(1, "Escriba el nombre del grupo").max(OPTION_NAME_MAX, `El nombre admite hasta ${OPTION_NAME_MAX} caracteres`)),
  options: z
    .array(z.string())
    .transform(cleanOptions)
    .pipe(
      z
        .array(z.string().max(OPTION_TEXT_MAX, `Cada opción admite hasta ${OPTION_TEXT_MAX} caracteres`))
        .min(1, "Escriba al menos una opción")
        .max(OPTION_ENTRY_OPTIONS_MAX, `Escriba hasta ${OPTION_ENTRY_OPTIONS_MAX} opciones`),
    ),
  targets: z.array(z.string()),
  cycles: z.array(z.number()),
  subjects: z.array(z.string()),
})

type Scope = { cycles: readonly number[]; subjects: readonly string[]; lost_subjects?: number }
type CycleGroup = { cycle: number | null; subjects: OptionSubject[] }
const NO_SUBJECTS: OptionSubject[] = []

const cycleName = (cycle: number | null): string => (cycle === null ? "Sin ciclo" : `Ciclo ${cycle}`)

/** «Todas las materias», «Ninguna materia» o «n materia(s)»; null when only cycles apply. */
const subjectsText = ({ cycles, subjects, lost_subjects: lost = 0 }: Scope): string | null => {
  if (subjects.length > 0) return `${subjects.length} materia(s)`
  if (cycles.length > 0) return null
  return lost > 0 ? "Ninguna materia" : "Todas las materias"
}

const cyclesText = ({ cycles }: Scope): string | null => (cycles.length === 0 ? null : `${cycles.length} ciclo(s)`)

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

/** «Perdió 1 campo», «Perdió 2 campos y 1 materia»; null when it lost nothing. */
const lostText = ({ lost_targets: fields = 0, lost_subjects: subjects = 0 }: BankEntry): string | null => {
  const parts = [...(fields > 0 ? [plural(fields, "campo", "campos")] : []), ...(subjects > 0 ? [plural(subjects, "materia", "materias")] : [])]
  return parts.length === 0 ? null : `Perdió ${parts.join(" y ")}`
}

const cycleGroupsOf = (subjects: readonly OptionSubject[]): CycleGroup[] => {
  const groups = new Map<number | null, OptionSubject[]>()
  for (const subject of subjects) groups.set(subject.cycle, [...(groups.get(subject.cycle) ?? []), subject])
  return [...groups].map(([cycle, list]) => ({ cycle, subjects: list }))
}

const optionCount = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

export function OptionBankSkeleton({ actions = true }: { actions?: boolean }) {
  return (
    <div data-skeleton="option-bank" className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-(--control-height) w-full" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((card) => (
          <Card key={card} className="min-w-0">
            <CardHeader className="gap-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-24" />
              {actions ? (
                <CardAction className="flex flex-col items-end justify-between gap-3 self-stretch">
                  <Skeleton className="size-(--control-height-sm)" />
                  <Skeleton className="size-4" />
                </CardAction>
              ) : null}
            </CardHeader>
          </Card>
        ))}
      </div>
    </div>
  )
}

const groupsOf = (targets: readonly OptionTarget[]): TargetGroup[] => {
  const groups = new Map<string, OptionTarget[]>()
  for (const target of targets) groups.set(target.group, [...(groups.get(target.group) ?? []), target])
  return [...groups].map(([title, list]) => ({ title, targets: list }))
}

const sectionNumber = (group: string): string | null => /^\s*(\d+)\./u.exec(group)?.[1] ?? null

/** Short place name: the field's own number when it has one ("7.1 Métodos…"), otherwise the section number ("5. Habilidades blandas"). */
export const placeName = (target: OptionTarget): string => {
  if (/^\s*\d/u.test(target.label)) return target.label
  const number = sectionNumber(target.group)
  return number ? `${number}. ${target.label}` : target.label
}

const entryLabel = (entry: NamedOptionEntry): string => entry.name ?? shortText(entry.options[0] ?? "")

const placesOf = (entry: NamedOptionEntry, targets: readonly OptionTarget[]): OptionTarget[] => targets.filter((target) => entry.targets.includes(target.id))

type EntryCardProps = {
  entry: BankEntry
  editable: boolean
  onEdit: (entry: NamedOptionEntry) => void
}

function EntryCard({ entry, editable, onEdit }: EntryCardProps) {
  const label = entryLabel(entry)
  return (
    <Card
      className={cn("h-full min-w-0", editable && `${clickableCardClass} ${highlightCardClass}`)}
      data-option-entry={entry.id}
      onClick={editable ? (event) => activateRow(event.nativeEvent, () => onEdit(entry)) : undefined}
    >
      <CardHeader className="h-full grid-rows-1">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 data-slot="card-title" className={cn("font-heading leading-snug font-medium break-words", editable && cardTitleClass)}>
            {label}
          </h2>
          <p className="text-sm text-muted-foreground">{optionCount(entry.options.length)}</p>
          {cyclesText(entry) ? <p className="text-sm text-muted-foreground">{cyclesText(entry)}</p> : null}
          {subjectsText(entry) ? <p className="text-sm text-muted-foreground">{subjectsText(entry)}</p> : null}
          {lostText(entry) ? (
            <p className="flex items-center gap-1.5 text-sm text-warning-soft-foreground" data-lost>
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              {lostText(entry)}
            </p>
          ) : null}
        </div>
        {editable ? (
          <CardAction className="row-span-1 flex flex-col items-end justify-between gap-3 self-stretch">
            <IconTooltip label="Editar">
              <Button type="button" variant="outline" size="icon-sm" aria-label={`Editar ${label}`} onClick={() => onEdit(entry)}>
                <Pencil aria-hidden="true" />
              </Button>
            </IconTooltip>
            <CardArrow />
          </CardAction>
        ) : null}
      </CardHeader>
    </Card>
  )
}

type OptionChipsProps = {
  value: string[]
  draft: string
  disabled: boolean
  error: string | undefined
  onChange: (next: string[]) => void
  onDraftChange: (text: string) => void
}

function OptionChips({ value, draft, disabled, error, onChange, onDraftChange }: OptionChipsProps) {
  const draftId = useId()
  const [editing, setEditing] = useState<{ index: number; text: string } | null>(null)
  const full = value.length >= OPTION_ENTRY_OPTIONS_MAX
  const add = (texts: string[]): void => onChange(cleanOptions([...value, ...texts]).slice(0, OPTION_ENTRY_OPTIONS_MAX))
  const remove = (index: number): void => onChange(value.filter((_, position) => position !== index))
  const commit = (): void => {
    if (editing === null) return
    const text = editing.text.trim()
    onChange(cleanOptions(text === "" ? value.filter((_, position) => position !== editing.index) : value.map((option, position) => (position === editing.index ? text : option))))
    setEditing(null)
  }
  const enter = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>): boolean => event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing
  const draftKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (!enter(event)) return
    event.preventDefault()
    if (draft.trim() !== "") add([draft])
    onDraftChange("")
  }
  const paste = (event: ClipboardEvent<HTMLInputElement>): void => {
    const text = event.clipboardData.getData("text")
    if (!/\r?\n/u.test(text)) return
    const lines = pastedLines(text)
    if (lines.length === 0) return
    event.preventDefault()
    add([...(draft.trim() === "" ? [] : [draft]), ...lines])
    onDraftChange("")
  }
  const editKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      setEditing(null)
      return
    }
    if (!enter(event)) return
    event.preventDefault()
    commit()
  }

  return (
    <FieldSet className="min-h-0 gap-4" data-invalid={Boolean(error)}>
      <FieldLegend variant="label" className="mb-0" required>
        Opciones
      </FieldLegend>
      {value.length > 0 ? (
        <ul aria-label="Opciones del grupo" className="flex min-h-0 flex-col gap-2 overflow-y-auto pr-1">
          {value.map((option, index) => (
            <li key={`${index}-${option}`} className="min-w-0">
              {editing?.index === index ? (
                <Textarea
                  autoFocus
                  value={editing.text}
                  rows={2}
                  maxLength={OPTION_TEXT_MAX}
                  aria-label={`Editar opción ${index + 1}`}
                  className="min-h-0 resize-none py-1.5"
                  onChange={(event) => setEditing({ index, text: event.target.value })}
                  onKeyDown={editKeyDown}
                  onBlur={commit}
                />
              ) : (
                <div className="flex items-start gap-2 rounded-md border bg-card py-2 pr-2 pl-3 text-sm">
                  <span className="w-4 shrink-0 text-muted-foreground" aria-hidden="true">
                    {index + 1}
                  </span>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`Editar opción ${index + 1}: ${shortText(option)}`}
                    className="line-clamp-3 min-w-0 flex-1 text-left break-words whitespace-pre-wrap"
                    onClick={() => setEditing({ index, text: option })}
                  >
                    {option}
                  </button>
                  <button type="button" disabled={disabled} aria-label={`Quitar opción ${index + 1}`} className="focus-ring shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground" onClick={() => remove(index)}>
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <label htmlFor={draftId} className="sr-only">
        Nueva opción
      </label>
      <Input
        id={draftId}
        type="text"
        value={draft}
        maxLength={OPTION_TEXT_MAX}
        disabled={disabled || full}
        aria-invalid={Boolean(error)}
        placeholder={value.length === 0 ? "Escriba una opción y presione Enter" : "Escriba otra y presione Enter"}
        onChange={(event) => onDraftChange(event.target.value)}
        onKeyDown={draftKeyDown}
        onPaste={paste}
      />
      <p className="text-sm text-muted-foreground empty:hidden" aria-live="polite">
        {full ? `Llegó al máximo de ${OPTION_ENTRY_OPTIONS_MAX} opciones` : null}
        {[...draft].length > LONG_OPTION ? ` · ${[...draft].length}/${OPTION_TEXT_MAX}` : ""}
      </p>
      {error ? <FieldError errors={[error]} /> : null}
    </FieldSet>
  )
}

const withoutNumber = (text: string): string => text.replace(/^\s*\d+(\.\d+)*\.?\s*/u, "").trim().toLocaleLowerCase("es")

type PlaceChecksProps = { targets: readonly OptionTarget[]; marked: readonly string[]; disabled: boolean; onChange: (next: string[]) => void }

function PlaceChecks({ targets, marked, disabled, onChange }: PlaceChecksProps) {
  return (
    <div className="flex flex-col gap-3">
      {groupsOf(targets).map((group) => {
        const [first] = group.targets
        const single = group.targets.length === 1 && first !== undefined && withoutNumber(first.label) === withoutNumber(group.title)
        return (
          <CheckboxGroup
            key={group.title}
            title={group.title}
            showTitle={!single}
            items={group.targets.map((target) => ({ id: target.id, label: single ? group.title : target.label }))}
            selected={marked}
            disabled={disabled}
            onChange={(ids) => onChange([...marked.filter((item) => !group.targets.some((target) => target.id === item)), ...ids.filter((item) => group.targets.some((target) => target.id === item))])}
          />
        )
      })}
    </div>
  )
}

type SubjectChecksProps = {
  subjects: readonly OptionSubject[]
  cycles: readonly number[]
  chosen: readonly string[]
  disabled: boolean
  onAll: (on: boolean) => void
  onGroup: (cycle: number | null, ids: string[]) => void
}

function SubjectChecks({ subjects, cycles, chosen, disabled, onAll, onGroup }: SubjectChecksProps) {
  const groups = cycleGroupsOf(subjects)
  const showMalla = new Set(subjects.map((subject) => subject.malla)).size > 1
  const selectedIn = (group: CycleGroup): string[] => group.subjects.filter((subject) => (group.cycle !== null && cycles.includes(group.cycle)) || chosen.includes(subject.id)).map((subject) => subject.id)
  const marked = groups.reduce((total, group) => total + selectedIn(group).length, 0)
  return (
    <div className="flex flex-col gap-3">
      <CheckRow checked={marked === subjects.length ? true : marked > 0 ? "indeterminate" : false} disabled={disabled} onCheckedChange={onAll}>
        <span className="font-medium">Todas las materias</span>
      </CheckRow>
      {groups.map((group) => (
        <CheckboxGroup
          key={group.cycle ?? "sin-ciclo"}
          title={cycleName(group.cycle)}
          allLabel="Todas"
          collapsible
          showAll
          items={group.subjects.map((subject) => ({ id: subject.id, label: showMalla ? `${subject.name} (${subject.malla})` : subject.name }))}
          selected={selectedIn(group)}
          disabled={disabled}
          onChange={(ids) => onGroup(group.cycle, ids)}
        />
      ))}
    </div>
  )
}

type EntryPanelProps = {
  open: boolean
  editing: BankEntry | null
  targets: readonly OptionTarget[]
  subjects: readonly OptionSubject[]
  careerId: string | null
  onOpenChange: (open: boolean) => void
  onSaved: (entry: NamedOptionEntry, created: boolean) => void
  onRemove?: (entry: NamedOptionEntry) => void
}

function EntryPanel({ open, editing, targets, subjects, careerId, onOpenChange, onSaved, onRemove }: EntryPanelProps) {
  const nameId = useId()
  const everyCycle = [...new Set(subjects.flatMap((subject) => (subject.cycle === null ? [] : [subject.cycle])))].sort((a, b) => a - b)
  const wholeCareer = editing === null || (editing.cycles.length === 0 && editing.subjects.length === 0)
  const form = useSchemaForm(entrySchema, {
    defaultValues: { name: editing?.name ?? "", options: editing ? [...editing.options] : [], targets: editing?.targets ?? [], cycles: wholeCareer ? everyCycle : (editing?.cycles ?? []), subjects: editing?.subjects ?? [] },
  })
  const [draft, setDraft] = useState("")
  const [step, setStep] = useState(0)
  const options = form.watch("options") ?? []
  const marked = form.watch("targets") ?? []
  const cycles = form.watch("cycles") ?? []
  const chosen = form.watch("subjects") ?? []
  const nameError = fieldMessage(form.formState.errors, "name")
  const optionsError = fieldMessage(form.formState.errors, "options")
  const targetsError = fieldMessage(form.formState.errors, "targets")
  const scopeError = fieldMessage(form.formState.errors, "cycles") ?? fieldMessage(form.formState.errors, "subjects")
  const formError = serverMessage(form.formState.errors)
  const saving = form.formState.isSubmitting
  const everySubject = everyCycle.length > 0 && chosen.length === 0 && everyCycle.every((cycle) => cycles.includes(cycle))
  const lostAll = editing !== null && editing.cycles.length === 0 && editing.subjects.length === 0 && (editing.lost_subjects ?? 0) > 0 && everySubject

  useEffect(() => {
    if (open && !editing) document.getElementById(nameId)?.focus()
  }, [open, editing, nameId])

  const setOptions = (next: string[]): void => {
    form.setValue("options", next)
    form.clearErrors("options")
  }
  const setMarked = (next: readonly string[]): void => {
    const chosenIds = new Set(next)
    form.setValue(
      "targets",
      targets.filter((target) => chosenIds.has(target.id)).map((target) => target.id),
    )
    form.clearErrors("targets")
  }
  const setAllSubjects = (on: boolean): void => {
    form.setValue("cycles", on ? everyCycle : [])
    form.setValue("subjects", [])
    form.clearErrors(["cycles", "subjects"])
  }
  const setGroup = (cycle: number | null, ids: string[]): void => {
    const inGroup = subjects.filter((subject) => subject.cycle === cycle).map((subject) => subject.id)
    const whole = cycle !== null && ids.length === inGroup.length
    form.setValue("cycles", cycle === null ? cycles : whole ? [...new Set([...cycles, cycle])].sort((a, b) => a - b) : cycles.filter((item) => item !== cycle))
    form.setValue("subjects", [...chosen.filter((id) => !inGroup.includes(id)), ...(whole ? [] : ids)])
    form.clearErrors(["cycles", "subjects"])
  }

  const save = form.handleSubmit(async (values) => {
    if (subjects.length > 0 && cycles.length === 0 && chosen.length === 0) {
      form.setError("cycles", { type: "manual", message: "Elija al menos un ciclo o una materia" })
      return
    }
    const input = subjects.length === 0 || everySubject ? { ...values, cycles: [], subjects: [] } : values
    try {
      const { message, entry } = editing ? await updateOptionEntry(editing.id, input, careerId) : await createOptionEntry(input, careerId)
      toast.success(message)
      onSaved(entry, editing === null)
    } catch (reason) {
      applyApiErrors(form.setError, reason, { fallback: "No se pudieron guardar las opciones", aliases: { process: SERVER_ERROR } })
    }
  })

  const lastStep = 2
  const stepNames = ["Contenido", "Campos", "Materias"]

  const absorbDraft = (): void => {
    if (draft.trim() === "") return
    setOptions(cleanOptions([...options, draft]).slice(0, OPTION_ENTRY_OPTIONS_MAX))
    setDraft("")
  }

  const goTo = async (target: number): Promise<void> => {
    if (step === 0 && target > 0) {
      absorbDraft()
      if (!(await form.trigger(["name", "options"], { shouldFocus: true }))) return
    }
    setStep(target)
  }

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.stopPropagation()
    if (step < lastStep) {
      event.preventDefault()
      await goTo(step + 1)
      return
    }
    absorbDraft()
    await save(event)
    const failed = (field: "name" | "options" | "targets" | "cycles" | "subjects"): boolean => form.getFieldState(field).error !== undefined
    if (failed("name") || failed("options")) setStep(0)
    else if (failed("targets")) setStep(1)
    else if (failed("cycles") || failed("subjects")) setStep(lastStep)
  }

  return (
    <FormModal open={open} onOpenChange={onOpenChange} triggerLabel="Nuevo grupo" title={editing ? "Editar grupo" : "Nuevo grupo"} description="Opciones que el docente elige en los campos y materias que marque" showTrigger={false}>
      {({ close: closeModal }) => (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <StepProgress steps={stepNames} current={step + 1} label="Pasos del grupo" />
          <div className="mt-5 -mb-10 flex h-[min(55dvh,26rem)] flex-col gap-5">
            {step === 0 ? (
              <>
                <Field data-invalid={Boolean(nameError)} className="shrink-0">
                  <FieldLabel htmlFor={nameId} required>
                    Nombre del grupo
                  </FieldLabel>
                  <Input
                    id={nameId}
                    maxLength={OPTION_NAME_MAX}
                    disabled={saving}
                    aria-required="true"
                    aria-invalid={Boolean(nameError)}
                    placeholder="Por ejemplo: Habilidades blandas"
                    {...form.register("name", { onChange: () => form.clearErrors("name") })}
                  />
                  {nameError ? <FieldError errors={[nameError]} /> : null}
                </Field>
                <OptionChips value={options} draft={draft} disabled={saving} error={optionsError} onChange={setOptions} onDraftChange={setDraft} />
              </>
            ) : null}
            {step === 1 ? (
              <FieldSet className="min-h-0 flex-1 gap-2" data-invalid={Boolean(targetsError)}>
                <FieldLegend variant="label" className="mb-0">
                  Campos donde aparece
                </FieldLegend>
                <FieldDescription>{targets.length === 0 ? "La plantilla no tiene campos que escriba el docente" : "Si no marca ninguno, el docente no las verá"}</FieldDescription>
                <div className="min-h-0 flex-1 overflow-y-auto pr-2">
                  <PlaceChecks targets={targets} marked={marked} disabled={saving} onChange={setMarked} />
                </div>
                {targetsError ? <FieldError errors={[targetsError]} /> : null}
              </FieldSet>
            ) : null}
            {step === 2 ? (
              <FieldSet className="min-h-0 flex-1 gap-2" data-invalid={Boolean(scopeError)}>
                <FieldLegend variant="label" className="mb-0" required={subjects.length > 0}>
                  Materias a las que aplica
                </FieldLegend>
                {subjects.length === 0 ? (
                  <FieldDescription>La carrera aún no tiene materias en una malla vigente; el grupo será para todas</FieldDescription>
                ) : (
                  <>
                    {lostAll ? <FieldDescription>Las materias de este grupo ya no están en la malla. Elija otras o déjelo para todas</FieldDescription> : null}
                    <div className="min-h-0 flex-1 overflow-y-auto pr-2">
                      <SubjectChecks subjects={subjects} cycles={cycles} chosen={chosen} disabled={saving} onAll={setAllSubjects} onGroup={setGroup} />
                    </div>
                  </>
                )}
                {scopeError ? <FieldError errors={[scopeError]} /> : null}
              </FieldSet>
            ) : null}
          </div>
          {formError ? <FeedbackAlert message={formError} className="mt-4" /> : null}
          <FormDialogFooter>
            {editing && onRemove ? (
              <div className="mr-auto flex flex-wrap gap-2">
                <Button type="button" variant="destructive-outline" disabled={saving} onClick={() => onRemove(editing)}>
                  <Trash2 data-icon="inline-start" aria-hidden="true" />
                  Eliminar grupo
                </Button>
              </div>
            ) : null}
            <div className="ml-auto flex gap-2">
              {step === 0 ? (
                <Button type="button" variant="outline" onClick={closeModal}>
                  Cancelar
                </Button>
              ) : (
                <Button type="button" variant="outline" disabled={saving} onClick={() => setStep(step - 1)}>
                  <ChevronLeft data-icon="inline-start" aria-hidden="true" />
                  Atrás
                </Button>
              )}
              {step < lastStep ? (
                <Button key="next" type="submit">
                  Siguiente
                  <ChevronRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              ) : (
                <Button key="save" type="submit" disabled={saving}>
                  {saving ? <Spinner data-icon="inline-start" /> : editing ? <Save data-icon="inline-start" aria-hidden="true" /> : <Plus data-icon="inline-start" aria-hidden="true" />}
                  {editing ? "Guardar" : "Crear grupo"}
                </Button>
              )}
            </div>
          </FormDialogFooter>
        </form>
      )}
    </FormModal>
  )
}

export function OptionBankPanel({ careerId, lockReason, addOpen, onAddOpenChange }: OptionBankPanelProps) {
  const queryClient = useQueryClient()
  const bankQuery = { queryKey: optionBankKeys.bank(careerId), queryFn: () => getOptionBank(careerId) }
  const query = useQuery(bankQuery)
  const entries = query.data?.entries ?? NO_ENTRIES
  const targets = query.data?.targets ?? NO_TARGETS
  const subjects = query.data?.subjects ?? NO_SUBJECTS
  const loaded = query.data !== undefined
  const loadError = !loaded && failedQuery(query) ? errorMessage(query.error, "No se pudo cargar el banco de opciones") : null
  const editable = lockReason === null
  const [isAddOpen, setAddOpen] = useModelOpen(addOpen, onAddOpenChange)
  const [editOpen, setEditOpen] = useState(false)
  const [session, setSession] = useState<{ round: number; entry: BankEntry | null }>({ round: 0, entry: null })
  const [removing, setRemoving] = useState<NamedOptionEntry | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [removeProcessing, setRemoveProcessing] = useState(false)
  const removingShown = useShownWhileClosing(removing)
  const dialogOpen = isAddOpen || editOpen
  const searchable = useCallback((entry: NamedOptionEntry) => [entry.name, ...entry.options, ...placesOf(entry, targets).map(placeName)], [targets])
  const filter = useClientFilter(entries, searchable, undefined, true)
  const lostGroups = entries.filter((entry) => lostText(entry) !== null).length

  useOpened(isAddOpen, () => setSession((current) => ({ round: current.round + 1, entry: null })))

  const setEntries = (update: (current: NamedOptionEntry[]) => NamedOptionEntry[]): void => {
    queryClient.setQueryData(bankQuery.queryKey, (current: OptionBank | undefined) => (current ? { ...current, entries: update(current.entries) } : current))
  }

  const openEdit = (entry: BankEntry): void => {
    setSession((current) => ({ round: current.round + 1, entry }))
    setEditOpen(true)
  }

  const closeDialog = (): void => {
    setAddOpen(false)
    setEditOpen(false)
  }

  const changeDialog = (open: boolean): void => {
    if (!open) closeDialog()
  }

  const saved = (entry: NamedOptionEntry, created: boolean): void => {
    setEntries((current) => (created ? [...current, entry] : current.map((item) => (item.id === entry.id ? entry : item))))
    closeDialog()
  }

  const askRemoval = (entry: NamedOptionEntry): void => {
    closeDialog()
    setRemoveError(null)
    setRemoving(entry)
  }

  const remove = async (): Promise<void> => {
    const target = removing
    if (!target) return
    setRemoveProcessing(true)
    try {
      const { message } = await deleteOptionEntry(target.id, careerId)
      setEntries((current) => current.filter((entry) => entry.id !== target.id))
      setRemoving(null)
      toast.success(message)
    } catch (reason) {
      setRemoveError(reason instanceof ApiError ? (Object.values(reason.errors)[0]?.[0] ?? reason.message) : "No se pudieron eliminar las opciones")
    } finally {
      setRemoveProcessing(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {loadError ? (
        <LoadErrorState message={loadError} onRetry={() => void query.refetch()} />
      ) : !loaded ? (
        <OptionBankSkeleton actions={editable} />
      ) : entries.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ListPlus aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{EMPTY_TITLE}</EmptyTitle>
            <EmptyDescription>{EMPTY_TEXT}</EmptyDescription>
          </EmptyHeader>
          {editable ? (
            <EmptyContent>
              <Button type="button" variant={dialogOpen ? "outline" : "default"} onClick={() => setAddOpen(true)}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Nuevo grupo
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {lostGroups > 0 ? (
            <Alert data-lost-notice>
              <TriangleAlert aria-hidden="true" />
              <AlertDescription>
                La plantilla o la malla cambió: {lostGroups === 1 ? "1 grupo perdió" : `${lostGroups} grupos perdieron`} campos o materias. Revíselos con «Editar».
              </AlertDescription>
            </Alert>
          ) : null}
          <ClientFilterBar filter={filter} inputId="option-bank-search" label="Buscar opciones" placeholder="Buscar por grupo, opción o campo" />
          {filter.items.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">Ningún grupo coincide con la búsqueda</p>
          ) : (
            <ul aria-label="Banco de opciones" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filter.items.map((entry) => (
                <li key={entry.id} className="min-w-0">
                  <EntryCard entry={entry} editable={editable} onEdit={openEdit} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {editable ? (
        <EntryPanel
          key={session.round}
          open={dialogOpen}
          editing={session.entry}
          targets={targets}
          subjects={subjects}
          careerId={careerId}
          onOpenChange={changeDialog}
          onSaved={saved}
          onRemove={askRemoval}
        />
      ) : null}

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar este grupo?</DialogTitle>
            <DialogDescription>
              Se quitan {optionCount(removingShown?.options.length ?? 0)}
              {removingShown?.name ? ` del grupo «${removingShown.name}»` : `, desde «${shortText(removingShown?.options[0] ?? "")}»`}. Los docentes dejarán de verlas. Lo que ya
              pegaron en sus sílabos se queda.
            </DialogDescription>
          </DialogHeader>
          {removeError ? <FeedbackAlert message={removeError} /> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="button" variant="destructive" disabled={removeProcessing} onClick={() => void remove()}>
              {removeProcessing ? <Spinner data-icon="inline-start" /> : <Trash2 data-icon="inline-start" aria-hidden="true" />}
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
