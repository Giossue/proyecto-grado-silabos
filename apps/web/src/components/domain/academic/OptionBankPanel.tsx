"use client"

import { ChevronDown, ChevronUp, ListPlus, Pencil, Plus, Save, Trash2, TriangleAlert, X } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useId, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react"
import { z } from "zod"
import { ApiError } from "@/api/client"
import { createOptionEntry, deleteOptionEntry, getOptionBank, optionBankKeys, updateOptionEntry, type BankEntry, type NamedOptionEntry, type OptionBank, type OptionSubject, type OptionTarget } from "@/api/option-bank"
import { CheckboxGroup } from "@/components/domain/CheckboxGroup"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardHeader } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useClientFilter } from "@/composables/useClientFilter"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { SERVER_ERROR, applyApiErrors, fieldMessage, serverMessage, useSchemaForm } from "@/lib/forms"
import { errorMessage, failedQuery } from "@/lib/queryClient"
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

/** «Todas las materias», «Ninguna materia», «1 materia» o «2 materias»; null when only cycles apply. */
const subjectsText = ({ cycles, subjects, lost_subjects: lost = 0 }: Scope): string | null => {
  if (subjects.length > 0) return subjects.length === 1 ? "1 materia" : `${subjects.length} materias`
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
        <p className="text-sm text-muted-foreground">{[optionCount(entry.options.length), subjectsText(entry)].filter(Boolean).join(" · ")}</p>
        {cyclesText(entry) ? <p className="text-sm text-muted-foreground">{cyclesText(entry)}</p> : null}
        {lostText(entry) ? (
          <p className="flex items-center gap-1.5 text-sm text-warning-soft-foreground" data-lost>
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            {lostText(entry)}
          </p>
        ) : null}
        {editable ? (
          <CardAction className="self-center">
            <IconTooltip label="Editar">
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Editar ${label}`} onClick={() => onEdit(entry)}>
                <Pencil aria-hidden="true" />
              </Button>
            </IconTooltip>
          </CardAction>
        ) : null}
      </CardHeader>
    </Card>
  )
}

const PANEL_ID = "option-group-panel"
const PANEL_CLASS =
  "top-0 right-0 left-auto flex h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 duration-(--motion-duration-normal) data-[state=open]:slide-in-from-right-8 data-[state=open]:zoom-in-100 data-[state=closed]:slide-out-to-right-8 data-[state=closed]:zoom-out-100 sm:w-(--layout-assistant-width) sm:max-w-none"

const CHIP_FIELD = "min-w-0 resize-none bg-transparent px-1 py-1 text-base outline-none placeholder:text-muted-foreground disabled:opacity-50"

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
  const enter = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing
  const draftKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (!enter(event)) return
    event.preventDefault()
    if (draft.trim() !== "") add([draft])
    onDraftChange("")
  }
  const paste = (event: ClipboardEvent<HTMLTextAreaElement>): void => {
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
    <FieldSet className="gap-2" data-invalid={Boolean(error)}>
      <FieldLegend variant="label" className="mb-0">
        Opciones
      </FieldLegend>
      <div className={cn("flex flex-col gap-2 rounded-md border border-input bg-control p-2 focus-within:ring-2 focus-within:ring-ring/40", error && "border-destructive")}>
        {value.length > 0 ? (
          <ul aria-label="Opciones del grupo" className="flex flex-col divide-y">
            {value.map((option, index) => (
              <li key={`${index}-${option}`} className="min-w-0">
                {editing?.index === index ? (
                  <textarea
                    autoFocus
                    value={editing.text}
                    rows={2}
                    maxLength={OPTION_TEXT_MAX}
                    aria-label={`Editar opción ${index + 1}`}
                    className={cn(CHIP_FIELD, "w-full rounded-md bg-card ring-1 ring-ring")}
                    onChange={(event) => setEditing({ index, text: event.target.value })}
                    onKeyDown={editKeyDown}
                    onBlur={commit}
                  />
                ) : (
                  <div className="flex items-start gap-1 py-1.5 pr-1 pl-1 text-sm">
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
        <textarea
          id={draftId}
          value={draft}
          rows={1}
          maxLength={OPTION_TEXT_MAX}
          disabled={disabled || full}
          placeholder={value.length === 0 ? "Escriba una opción y presione Enter" : "Escriba otra y presione Enter"}
          className={cn(CHIP_FIELD, "field-sizing-content w-full", value.length > 0 && "border-t pt-2")}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={draftKeyDown}
          onPaste={paste}
        />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {full ? `Llegó al máximo de ${OPTION_ENTRY_OPTIONS_MAX} opciones` : value.length === 0 ? "Ninguna opción todavía. Si pega una lista, cada línea queda como una opción" : optionCount(value.length)}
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
  onCycles: (cycles: number[]) => void
  onSubject: (id: string, value: boolean) => void
}

function SubjectChecks({ subjects, cycles, chosen, disabled, onCycles, onSubject }: SubjectChecksProps) {
  const [picking, setPicking] = useState(chosen.length > 0)
  const groups = cycleGroupsOf(subjects)
  const showMalla = new Set(subjects.map((subject) => subject.malla)).size > 1
  const open = groups.filter((group) => group.cycle === null || !cycles.includes(group.cycle))
  return (
    <div className="flex flex-col gap-3">
      <CheckboxGroup
        title="Ciclos"
        allLabel="Todas"
        items={groups.flatMap((group) => (group.cycle === null ? [] : [{ id: String(group.cycle), label: cycleName(group.cycle) }]))}
        selected={cycles.map(String)}
        disabled={disabled}
        onChange={(ids) => onCycles(ids.map(Number).sort((a, b) => a - b))}
      />
      <Button type="button" variant="ghost" size="sm" className="w-fit" aria-expanded={picking} disabled={disabled} onClick={() => setPicking(!picking)}>
        {picking ? <ChevronUp data-icon="inline-start" aria-hidden="true" /> : <ChevronDown data-icon="inline-start" aria-hidden="true" />}
        {chosen.length > 0 ? `Materias elegidas: ${chosen.length}` : "Elegir materias sueltas"}
      </Button>
      {picking ? (
        <div className="flex flex-col gap-3">
          {open.map((group) => (
            <CheckboxGroup
              key={group.cycle ?? "sin-ciclo"}
              title={cycleName(group.cycle)}
              showAll={false}
              items={group.subjects.map((subject) => ({ id: subject.id, label: showMalla ? `${subject.name} (${subject.malla})` : subject.name }))}
              selected={chosen}
              disabled={disabled}
              onChange={(ids) => group.subjects.forEach((subject) => ids.includes(subject.id) !== chosen.includes(subject.id) && onSubject(subject.id, ids.includes(subject.id)))}
            />
          ))}
          {open.length === 0 ? <p className="text-sm text-muted-foreground">Ya marcó todos los ciclos</p> : null}
        </div>
      ) : null}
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

  const close = (): void => onOpenChange(false)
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
  const setCycles = (next: number[]): void => {
    const added = next.filter((cycle) => !cycles.includes(cycle))
    const covered = subjects.filter((subject) => subject.cycle !== null && added.includes(subject.cycle)).map((subject) => subject.id)
    form.setValue("cycles", next)
    form.setValue("subjects", chosen.filter((id) => !covered.includes(id)))
    form.clearErrors(["cycles", "subjects"])
  }
  const setSubject = (id: string, value: boolean): void => {
    form.setValue("subjects", value ? [...chosen, id] : chosen.filter((item) => item !== id))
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

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.stopPropagation()
    if (draft.trim() !== "") {
      setOptions(cleanOptions([...options, draft]).slice(0, OPTION_ENTRY_OPTIONS_MAX))
      setDraft("")
    }
    await save(event)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent id={PANEL_ID} aria-describedby={undefined} className={PANEL_CLASS}>
        <DialogHeader className="border-b p-4 text-left">
          <DialogTitle className="px-0 pr-8">{editing ? "Editar grupo" : "Nuevo grupo"}</DialogTitle>
        </DialogHeader>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => void submit(event)} noValidate>
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-4">
            <Field data-invalid={Boolean(nameError)}>
              <FieldLabel htmlFor={nameId}>Nombre del grupo</FieldLabel>
              <Input id={nameId} maxLength={OPTION_NAME_MAX} disabled={saving} aria-invalid={Boolean(nameError)} placeholder="Por ejemplo: Habilidades blandas" {...form.register("name")} />
              {nameError ? <FieldError errors={[nameError]} /> : null}
            </Field>
            <OptionChips value={options} draft={draft} disabled={saving} error={optionsError} onChange={setOptions} onDraftChange={setDraft} />
            <FieldSet className="gap-2" data-invalid={Boolean(targetsError)}>
              <FieldLegend variant="label" className="mb-0">
                ¿Dónde aparece?
              </FieldLegend>
              <FieldDescription>{targets.length === 0 ? "La plantilla no tiene campos que escriba el docente" : "Si no marca ninguno, el docente no las verá"}</FieldDescription>
              <PlaceChecks targets={targets} marked={marked} disabled={saving} onChange={setMarked} />
              {targetsError ? <FieldError errors={[targetsError]} /> : null}
            </FieldSet>
            <FieldSet className="gap-2" data-invalid={Boolean(scopeError)}>
              <FieldLegend variant="label" className="mb-0">
                ¿Para qué materias?
              </FieldLegend>
              {subjects.length === 0 ? (
                <FieldDescription>La carrera aún no tiene materias en una malla vigente; el grupo será para todas</FieldDescription>
              ) : (
                <>
                  {lostAll ? <FieldDescription>Las materias de este grupo ya no están en la malla. Elija otras o déjelo para todas</FieldDescription> : null}
                  <SubjectChecks subjects={subjects} cycles={cycles} chosen={chosen} disabled={saving} onCycles={setCycles} onSubject={setSubject} />
                </>
              )}
              {scopeError ? <FieldError errors={[scopeError]} /> : null}
            </FieldSet>
            {formError ? <FeedbackAlert message={formError} /> : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-t p-4">
            {editing && onRemove ? (
              <Button type="button" variant="ghost" className="text-destructive-text hover:text-destructive-text" disabled={saving} onClick={() => onRemove(editing)}>
                <Trash2 data-icon="inline-start" aria-hidden="true" />
                Eliminar grupo
              </Button>
            ) : null}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" onClick={close}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner data-icon="inline-start" /> : editing ? <Save data-icon="inline-start" aria-hidden="true" /> : <Plus data-icon="inline-start" aria-hidden="true" />}
                {editing ? "Guardar" : "Crear grupo"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
