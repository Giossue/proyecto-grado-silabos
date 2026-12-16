"use client"

import { ArrowLeft, ArrowRight, ListPlus, Pencil, Plus, Save, Trash2, TriangleAlert, X } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react"
import { z } from "zod"
import { ApiError } from "@/api/client"
import { createOptionEntry, deleteOptionEntry, getOptionBank, optionBankKeys, updateOptionEntry, type BankEntry, type NamedOptionEntry, type OptionBank, type OptionEntryInput, type OptionSubject, type OptionTarget } from "@/api/option-bank"
import { ChoiceGroup } from "@/components/domain/ChoiceGroup"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormDialog } from "@/components/domain/FormDialog"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardHeader } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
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
import { toast } from "@/lib/toast"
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
const ALL_SUBJECTS = "todas"
const SOME_SUBJECTS = "algunas"
const SCOPE_CHOICES = [
  { value: ALL_SUBJECTS, label: "Todas las materias" },
  { value: SOME_SUBJECTS, label: "Solo algunas" },
]

const cycleName = (cycle: number | null): string => (cycle === null ? "Sin ciclo" : `Ciclo ${cycle}`)
const joined = (items: readonly (string | number)[]): string => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`)

/** «Todas las materias», «Ciclos 1, 2 y 3», «2 materias» or «Ciclo 1 y 1 materia». */
export const scopeText = ({ cycles, subjects, lost_subjects: lost = 0 }: Scope): string => {
  const parts = [
    ...(cycles.length === 0 ? [] : [`${cycles.length === 1 ? "Ciclo" : "Ciclos"} ${joined(cycles)}`]),
    ...(subjects.length === 0 ? [] : [subjects.length === 1 ? "1 materia" : `${subjects.length} materias`]),
  ]
  if (parts.length === 0) return lost > 0 ? "Ninguna materia" : "Todas las materias"
  return parts.join(" y ")
}

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

/** «Perdió 1 campo», «Perdió 2 campos y 1 materia»; null when it lost nothing. */
export const lostText = ({ lost_targets: fields = 0, lost_subjects: subjects = 0 }: BankEntry): string | null => {
  const parts = [...(fields > 0 ? [plural(fields, "campo", "campos")] : []), ...(subjects > 0 ? [plural(subjects, "materia", "materias")] : [])]
  return parts.length === 0 ? null : `Perdió ${parts.join(" y ")}`
}

const cycleGroupsOf = (subjects: readonly OptionSubject[]): CycleGroup[] => {
  const groups = new Map<number | null, OptionSubject[]>()
  for (const subject of subjects) groups.set(subject.cycle, [...(groups.get(subject.cycle) ?? []), subject])
  return [...groups].map(([cycle, list]) => ({ cycle, subjects: list }))
}

export const optionCount = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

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
                <CardAction>
                  <Skeleton className="h-8 w-20" />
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
    <Card className="h-full min-w-0" data-option-entry={entry.id}>
      <CardHeader className="items-center">
        <h2 data-slot="card-title" className="font-heading leading-snug font-medium break-words">
          {label}
        </h2>
        <p className="text-sm text-muted-foreground">
          {optionCount(entry.options.length)} · {scopeText(entry)}
        </p>
        {lostText(entry) ? (
          <p className="flex items-center gap-1.5 text-sm text-warning-soft-foreground" data-lost>
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            {lostText(entry)}
          </p>
        ) : null}
        {editable ? (
          <CardAction className="self-center">
            <Button type="button" variant="outline" size="sm" aria-label={`Editar ${label}`} onClick={() => onEdit(entry)}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              Editar
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
    </Card>
  )
}

type OptionsListProps = {
  value: string[]
  disabled: boolean
  error: string | undefined
  onChange: (next: string[]) => void
}

function OptionsList({ value, disabled, error, onChange }: OptionsListProps) {
  const list = useRef<HTMLOListElement | null>(null)
  const focusAt = useRef<number | null>(null)
  const rows = value.length === 0 ? [""] : value
  const removable = rows.length > 1
  const full = rows.length >= OPTION_ENTRY_OPTIONS_MAX
  const filled = cleanOptions(rows).length

  useEffect(() => {
    if (focusAt.current === null) return
    const index = focusAt.current
    focusAt.current = null
    list.current?.querySelectorAll<HTMLTextAreaElement>("textarea")[index]?.focus()
  })

  const write = (index: number, text: string): void => onChange(rows.map((row, position) => (position === index ? text : row)))
  const insertAfter = (index: number): void => {
    if (full) return
    focusAt.current = index + 1
    onChange([...rows.slice(0, index + 1), "", ...rows.slice(index + 1)])
  }
  const remove = (index: number): void => {
    focusAt.current = Math.max(0, index - 1)
    onChange(rows.filter((_, position) => position !== index))
  }
  const keyDown = (index: number, event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    insertAfter(index)
  }
  const paste = (index: number, event: ClipboardEvent<HTMLTextAreaElement>): void => {
    const text = event.clipboardData.getData("text")
    if (!/\r?\n/u.test(text)) return
    const lines = pastedLines(text)
    if (lines.length === 0) return
    event.preventDefault()
    const current = rows[index]?.trim() ? [rows[index]!] : []
    onChange([...rows.slice(0, index), ...current, ...lines, ...rows.slice(index + 1)])
  }

  return (
    <FieldSet className="gap-3" data-invalid={Boolean(error)}>
      <FieldLegend variant="label" className="mb-0">
        Opciones
      </FieldLegend>
      <FieldDescription>Escriba una en cada casilla; Enter agrega la siguiente. Si pega una lista, cada línea queda como una opción.</FieldDescription>
      <ol ref={list} className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li key={index} className="flex items-start gap-2">
            <span aria-hidden="true" className="w-6 shrink-0 pt-2 text-right text-muted-foreground tabular-nums">
              {index + 1}.
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Textarea
                value={row}
                rows={1}
                aria-label={`Opción ${index + 1}`}
                placeholder="Escriba la opción"
                maxLength={OPTION_TEXT_MAX}
                disabled={disabled}
                className="min-h-9"
                onChange={(event) => write(index, event.target.value)}
                onKeyDown={(event) => keyDown(index, event)}
                onPaste={(event) => paste(index, event)}
              />
              {[...row].length > LONG_OPTION ? (
                <span className="text-right text-xs text-muted-foreground">
                  {[...row].length}/{OPTION_TEXT_MAX}
                </span>
              ) : null}
            </div>
            {removable ? (
              <IconTooltip label={`Quitar opción ${index + 1}`}>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar opción ${index + 1}`} disabled={disabled} onClick={() => remove(index)}>
                  <X aria-hidden="true" />
                </Button>
              </IconTooltip>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="ml-8 flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={disabled || full} onClick={() => insertAfter(rows.length - 1)}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar otra opción
        </Button>
        <span className="text-sm text-muted-foreground" aria-live="polite">
          {filled === 0 ? "Ninguna opción todavía" : optionCount(filled)}
        </span>
      </div>
      {error ? <FieldError errors={[error]} /> : null}
    </FieldSet>
  )
}

type CheckState = boolean | "indeterminate"

const withoutNumber = (text: string): string => text.replace(/^\s*\d+(\.\d+)*\.?\s*/u, "").trim().toLocaleLowerCase("es")

const markedText = (count: number): string => (count === 0 ? "Ningún campo marcado" : count === 1 ? "1 campo marcado" : `${count} campos marcados`)

type PlaceGroupProps = {
  group: TargetGroup
  marked: readonly string[]
  disabled: boolean
  onToggle: (id: string, value: boolean) => void
  onToggleGroup: (group: TargetGroup, value: boolean) => void
}

function PlaceRow({ target, label, checked, disabled, onToggle }: { target: OptionTarget; label: string; checked: boolean; disabled: boolean; onToggle: PlaceGroupProps["onToggle"] }) {
  const id = useId()
  return (
    <Field orientation="horizontal" className="px-3 py-2.5">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(value) => onToggle(target.id, value === true)} />
      <FieldLabel htmlFor={id} className="font-normal">
        {label}
      </FieldLabel>
    </Field>
  )
}

function PlaceGroup({ group, marked, disabled, onToggle, onToggleGroup }: PlaceGroupProps) {
  const id = useId()
  const [first] = group.targets
  if (group.targets.length === 1 && first && withoutNumber(first.label) === withoutNumber(group.title)) {
    return (
      <div className="rounded-lg border">
        <PlaceRow target={first} label={group.title} checked={marked.includes(first.id)} disabled={disabled} onToggle={onToggle} />
      </div>
    )
  }
  const count = group.targets.filter((target) => marked.includes(target.id)).length
  const all: CheckState = count === 0 ? false : count === group.targets.length ? true : "indeterminate"
  return (
    <div role="group" aria-labelledby={`${id}-title`} className="overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between gap-3 border-b bg-muted/50 px-3 py-2">
        <span id={`${id}-title`} className="font-semibold">
          {group.title}
        </span>
        {group.targets.length > 1 ? (
          <Field orientation="horizontal" className="w-auto shrink-0 gap-2">
            <Checkbox id={`${id}-all`} checked={all} disabled={disabled} onCheckedChange={(value) => onToggleGroup(group, value === true)} />
            <FieldLabel htmlFor={`${id}-all`} className="text-sm font-normal text-muted-foreground">
              Todos
            </FieldLabel>
          </Field>
        ) : null}
      </div>
      <ul className="flex flex-col divide-y">
        {group.targets.map((target) => (
          <li key={target.id}>
            <PlaceRow target={target} label={target.label} checked={marked.includes(target.id)} disabled={disabled} onToggle={onToggle} />
          </li>
        ))}
      </ul>
    </div>
  )
}

type CycleBoxProps = {
  group: CycleGroup
  cycles: readonly number[]
  chosen: readonly string[]
  showMalla: boolean
  disabled: boolean
  onCycle: (cycle: number, value: boolean) => void
  onSubject: (id: string, value: boolean) => void
}

function CycleBox({ group, cycles, chosen, showMalla, disabled, onCycle, onSubject }: CycleBoxProps) {
  const id = useId()
  const whole = group.cycle !== null && cycles.includes(group.cycle)
  return (
    <div role="group" aria-labelledby={`${id}-title`} className="overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between gap-3 border-b bg-muted/50 px-3 py-2">
        <span id={`${id}-title`} className="font-semibold">
          {cycleName(group.cycle)}
        </span>
        {group.cycle !== null ? (
          <Field orientation="horizontal" className="w-auto shrink-0 gap-2">
            <Checkbox id={`${id}-all`} checked={whole} disabled={disabled} onCheckedChange={(value) => onCycle(group.cycle as number, value === true)} />
            <FieldLabel htmlFor={`${id}-all`} className="text-sm font-normal text-muted-foreground">
              Todo el ciclo
            </FieldLabel>
          </Field>
        ) : null}
      </div>
      <ul className="flex flex-col divide-y">
        {group.subjects.map((subject) => (
          <li key={subject.id}>
            <Field orientation="horizontal" className="px-3 py-2.5">
              <Checkbox id={`${id}-${subject.id}`} checked={whole || chosen.includes(subject.id)} disabled={disabled || whole} onCheckedChange={(value) => onSubject(subject.id, value === true)} />
              <FieldLabel htmlFor={`${id}-${subject.id}`} className="font-normal">
                {showMalla ? `${subject.name} (${subject.malla})` : subject.name}
              </FieldLabel>
            </Field>
          </li>
        ))}
      </ul>
    </div>
  )
}

type EntryDialogProps = {
  open: boolean
  editing: BankEntry | null
  targets: readonly OptionTarget[]
  subjects: readonly OptionSubject[]
  careerId: string | null
  onOpenChange: (open: boolean) => void
  onSaved: (entry: NamedOptionEntry, created: boolean) => void
  onRemove?: (entry: NamedOptionEntry) => void
  /** Keeps the edit in the screen instead of saving it, as in the AI proposal. */
  keep?: (input: OptionEntryInput) => void
}

export function EntryDialog({ open, editing, targets, subjects, careerId, onOpenChange, onSaved, onRemove, keep }: EntryDialogProps) {
  const nameId = useId()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const form = useSchemaForm(entrySchema, {
    defaultValues: { name: editing?.name ?? "", options: editing ? [...editing.options] : [""], targets: editing?.targets ?? [], cycles: editing?.cycles ?? [], subjects: editing?.subjects ?? [] },
  })
  const [scope, setScope] = useState(editing && (editing.cycles.length > 0 || editing.subjects.length > 0 || (editing.lost_subjects ?? 0) > 0) ? SOME_SUBJECTS : ALL_SUBJECTS)
  const options = form.watch("options") ?? []
  const marked = form.watch("targets") ?? []
  const cycles = form.watch("cycles") ?? []
  const chosen = form.watch("subjects") ?? []
  const scopeError = fieldMessage(form.formState.errors, "cycles") ?? fieldMessage(form.formState.errors, "subjects")
  const showMalla = new Set(subjects.map((subject) => subject.malla)).size > 1
  const nameError = fieldMessage(form.formState.errors, "name")
  const optionsError = fieldMessage(form.formState.errors, "options")
  const targetsError = fieldMessage(form.formState.errors, "targets")
  const formError = serverMessage(form.formState.errors)
  const saving = form.formState.isSubmitting
  const title = editing ? "Editar grupo" : "Nuevo grupo"
  const description =
    step === 1 ? "Paso 1 de 3: escriba el nombre y las opciones" : step === 2 ? "Paso 2 de 3: marque dónde las verá el docente" : "Paso 3 de 3: elija para qué materias es"

  const setOptions = (next: string[]): void => {
    form.setValue("options", next)
    form.clearErrors("options")
  }
  const setMarked = (next: readonly string[]): void => {
    const chosen = new Set(next)
    form.setValue(
      "targets",
      targets.filter((target) => chosen.has(target.id)).map((target) => target.id),
    )
    form.clearErrors("targets")
  }
  const toggle = (id: string, value: boolean): void => setMarked(value ? [...marked, id] : marked.filter((item) => item !== id))
  const toggleGroup = (group: TargetGroup, value: boolean): void => {
    const ids = group.targets.map((target) => target.id)
    setMarked(value ? [...marked, ...ids] : marked.filter((item) => !ids.includes(item)))
  }

  const setCycle = (cycle: number, value: boolean): void => {
    const inCycle = subjects.filter((subject) => subject.cycle === cycle).map((subject) => subject.id)
    form.setValue("cycles", value ? [...new Set([...cycles, cycle])].sort((a, b) => a - b) : cycles.filter((item) => item !== cycle))
    if (value) form.setValue("subjects", chosen.filter((id) => !inCycle.includes(id)))
    form.clearErrors(["cycles", "subjects"])
  }
  const setSubject = (id: string, value: boolean): void => {
    form.setValue("subjects", value ? [...chosen, id] : chosen.filter((item) => item !== id))
    form.clearErrors(["cycles", "subjects"])
  }
  const changeScope = (value: string): void => {
    setScope(value === SOME_SUBJECTS ? SOME_SUBJECTS : ALL_SUBJECTS)
    form.clearErrors(["cycles", "subjects"])
  }

  const save = form.handleSubmit(async (values) => {
    const everyone = scope === ALL_SUBJECTS || subjects.length === 0
    if (!everyone && values.cycles.length === 0 && values.subjects.length === 0) {
      form.setError("cycles", { type: "client", message: "Marque al menos un ciclo o una materia" })
      return
    }
    const input = everyone ? { ...values, cycles: [], subjects: [] } : values
    if (keep) return keep(input)
    try {
      const { message, entry } = editing ? await updateOptionEntry(editing.id, input, careerId) : await createOptionEntry(input, careerId)
      toast.success(message)
      onSaved(entry, editing === null)
    } catch (reason) {
      const errors = applyApiErrors(form.setError, reason, { fallback: "No se pudieron guardar las opciones", aliases: { process: SERVER_ERROR } })
      if (errors.name || errors.options) setStep(1)
      else if (errors.targets) setStep(2)
    }
  })

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.stopPropagation()
    if (step === 1) {
      event.preventDefault()
      if (await form.trigger(["name", "options"], { shouldFocus: true })) setStep(2)
      return
    }
    if (step === 2) {
      event.preventDefault()
      setStep(3)
      return
    }
    await save(event)
  }

  const nextStep = step !== 3

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} showTrigger={false} triggerLabel={title} title={title} description={description} compact fit>
      {({ close }) => (
        <form className="flex flex-col gap-6" onSubmit={(event) => void submit(event)} noValidate>
          {step === 1 ? (
            <>
              <Field data-invalid={Boolean(nameError)}>
                <FieldLabel htmlFor={nameId}>Nombre del grupo</FieldLabel>
                <Input id={nameId} maxLength={OPTION_NAME_MAX} disabled={saving} aria-invalid={Boolean(nameError)} placeholder="Por ejemplo: Habilidades blandas" {...form.register("name")} />
                {nameError ? <FieldError errors={[nameError]} /> : null}
              </Field>
              <OptionsList value={options} disabled={saving} error={optionsError} onChange={setOptions} />
            </>
          ) : step === 3 ? (
            <FieldSet className="gap-3" data-invalid={Boolean(scopeError)}>
              <FieldLegend variant="label" className="mb-0">
                ¿Para qué materias?
              </FieldLegend>
              {subjects.length === 0 ? (
                <FieldDescription>La carrera aún no tiene materias en una malla vigente; el grupo será para todas.</FieldDescription>
              ) : (
                <>
                  <ChoiceGroup value={scope} options={SCOPE_CHOICES} label="Para qué materias" disabled={saving} onValueChange={changeScope} />
                  {scope === SOME_SUBJECTS ? (
                    <div className="flex flex-col gap-3">
                      {cycleGroupsOf(subjects).map((group) => (
                        <CycleBox key={group.cycle ?? "sin-ciclo"} group={group} cycles={cycles} chosen={chosen} showMalla={showMalla} disabled={saving} onCycle={setCycle} onSubject={setSubject} />
                      ))}
                    </div>
                  ) : null}
                </>
              )}
              {scopeError ? <FieldError errors={[scopeError]} /> : null}
            </FieldSet>
          ) : (
            <FieldSet className="gap-3" data-invalid={Boolean(targetsError)}>
              <FieldLegend variant="label" className="mb-0">
                ¿Dónde aparece?
              </FieldLegend>
              <FieldDescription>Si no marca ninguno, el docente no las verá.</FieldDescription>
              {targets.length === 0 ? <FieldDescription>La plantilla no tiene campos que escriba el docente</FieldDescription> : null}
              <div className="flex flex-col gap-3">
                {groupsOf(targets).map((group) => (
                  <PlaceGroup key={group.title} group={group} marked={marked} disabled={saving} onToggle={toggle} onToggleGroup={toggleGroup} />
                ))}
              </div>
              {targetsError ? <FieldError errors={[targetsError]} /> : null}
            </FieldSet>
          )}
          {formError ? <FeedbackAlert message={formError} /> : null}
          <FormDialogActions
            close={close}
            processing={saving}
            icon={nextStep ? ArrowRight : Save}
            label={nextStep ? "Siguiente" : "Guardar"}
            secondary={
              step !== 1 ? (
                <>
                  <Button type="button" variant="outline" disabled={saving} onClick={() => setStep(step === 3 ? 2 : 1)}>
                    <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                    Atrás
                  </Button>
                  <p className="self-center text-sm text-muted-foreground" aria-live="polite">
                    {step === 2 ? markedText(marked.length) : scope === ALL_SUBJECTS || subjects.length === 0 ? "Todas las materias" : scopeText({ cycles, subjects: chosen })}
                  </p>
                </>
              ) : editing && onRemove ? (
                <Button type="button" variant="ghost" className="text-destructive-text hover:text-destructive-text" disabled={saving} onClick={() => onRemove(editing)}>
                  <Trash2 data-icon="inline-start" aria-hidden="true" />
                  Eliminar grupo
                </Button>
              ) : null
            }
          />
        </form>
      )}
    </FormDialog>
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
  const filter = useClientFilter(entries, searchable)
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
              <Button type="button" onClick={() => setAddOpen(true)}>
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
        <EntryDialog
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
