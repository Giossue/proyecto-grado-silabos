"use client"

import { Pencil, Plus, Save, Trash2, X } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent } from "react"
import { z } from "zod"
import { ApiError } from "@/api/client"
import { createOptionEntry, deleteOptionEntry, getOptionBank, optionBankKeys, updateOptionEntry, type NamedOptionEntry, type OptionBank, type OptionTarget } from "@/api/option-bank"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormDialog } from "@/components/domain/FormDialog"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useClientFilter } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { activateRow, clickableRowClass, rowButtonClass } from "@/lib/rowActivation"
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

const EMPTY_TEXT = "Todavía no hay opciones. Agregue las primeras para que los docentes las peguen en su sílabo."
const NO_ENTRIES: NamedOptionEntry[] = []
const NO_TARGETS: OptionTarget[] = []
const LONG_OPTION = 800
const SHORT_LABEL = 60
const shortText = (text: string): string => (text.length > SHORT_LABEL ? `${text.slice(0, SHORT_LABEL - 1)}…` : text)

const cleanOptions = (options: readonly string[]): string[] => [...new Set(options.map((option) => option.trim()).filter((option) => option !== ""))]

const entrySchema = z.object({
  name: z
    .string()
    .transform((name) => name.trim())
    .pipe(z.string().max(OPTION_NAME_MAX, `El nombre admite hasta ${OPTION_NAME_MAX} caracteres`))
    .transform((name) => (name === "" ? null : name)),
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
})

const optionCount = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

const pastedLines = (text: string): string[] =>
  text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line !== "")

export function OptionBankSkeleton({ actions = true }: { actions?: boolean }) {
  return (
    <div data-skeleton="option-bank" className="flex flex-col gap-4" aria-hidden="true">
      <LoadingSkeleton variant="table" rows={4} columns={actions ? 3 : 2} actions={actions} cellLines={[2, 1]} />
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

function EntryOptions({ entry, onOpen }: { entry: NamedOptionEntry; onOpen: (() => void) | null }) {
  const label = entryLabel(entry)
  return (
    <>
      {onOpen ? (
        <button type="button" className={rowButtonClass} onClick={onOpen}>
          {label}
        </button>
      ) : (
        <span>{label}</span>
      )}
      <span className="block text-sm text-muted-foreground">{optionCount(entry.options.length)}</span>
    </>
  )
}

function EntryTargets({ entry, targets }: { entry: NamedOptionEntry; targets: readonly OptionTarget[] }) {
  const places = placesOf(entry, targets)
  if (places.length === 0) return <span className="text-muted-foreground">En ningún campo; el docente no las ve</span>
  return (
    <ul className="flex flex-col gap-0.5">
      {places.map((target) => (
        <li key={target.id} className="whitespace-normal">
          {placeName(target)}
        </li>
      ))}
    </ul>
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
  const focusLast = useRef(false)
  const rows = value.length === 0 ? [""] : value
  const removable = rows.length > 1

  useEffect(() => {
    if (!focusLast.current) return
    focusLast.current = false
    list.current?.querySelector<HTMLTextAreaElement>("li:last-child textarea")?.focus()
  })

  const write = (index: number, text: string): void => onChange(rows.map((row, position) => (position === index ? text : row)))
  const add = (): void => {
    focusLast.current = true
    onChange([...rows, ""])
  }
  const remove = (index: number): void => onChange(rows.filter((_, position) => position !== index))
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
      <FieldDescription>Escriba una en cada casilla. Si pega una lista, cada línea queda como una opción.</FieldDescription>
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
      <Button type="button" variant="outline" size="sm" className="ml-8 self-start" disabled={disabled || rows.length >= OPTION_ENTRY_OPTIONS_MAX} onClick={add}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Agregar otra opción
      </Button>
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

type EntryDialogProps = {
  open: boolean
  editing: NamedOptionEntry | null
  targets: readonly OptionTarget[]
  careerId: string | null
  onOpenChange: (open: boolean) => void
  onSaved: (entry: NamedOptionEntry, created: boolean) => void
}

function EntryDialog({ open, editing, targets, careerId, onOpenChange, onSaved }: EntryDialogProps) {
  const nameId = useId()
  const form = useSchemaForm(entrySchema, { defaultValues: { name: editing?.name ?? "", options: editing ? [...editing.options] : [""], targets: editing?.targets ?? [] } })
  const options = form.watch("options") ?? []
  const marked = form.watch("targets") ?? []
  const nameError = fieldMessage(form.formState.errors, "name")
  const optionsError = fieldMessage(form.formState.errors, "options")
  const targetsError = fieldMessage(form.formState.errors, "targets")
  const formError = serverMessage(form.formState.errors)
  const saving = form.formState.isSubmitting
  const title = editing ? "Editar opciones" : "Agregar opciones"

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

  const save = form.handleSubmit(async (input) => {
    try {
      const { message, entry } = editing ? await updateOptionEntry(editing.id, input, careerId) : await createOptionEntry(input, careerId)
      toast.success(message)
      onSaved(entry, editing === null)
    } catch (reason) {
      applyApiErrors(form.setError, reason, { fallback: "No se pudieron guardar las opciones", aliases: { process: SERVER_ERROR } })
    }
  })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      showTrigger={false}
      triggerLabel={title}
      title={title}
      description="El docente las pega en los campos que marque y las puede cambiar"
      wide
      fit
      ownScroll
    >
      {({ close }) => (
        <form className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={(event) => void save(event)} noValidate>
          <div className="flex min-h-0 flex-1 flex-col gap-6 max-md:overflow-y-auto md:grid md:grid-cols-2 md:grid-rows-[minmax(0,1fr)]">
            <ScrollArea className="max-md:shrink-0">
              <div className="flex flex-col gap-6 p-1 md:pr-4">
                <Field data-invalid={Boolean(nameError)}>
                  <FieldLabel htmlFor={nameId}>Nombre del grupo</FieldLabel>
                  <Input id={nameId} maxLength={OPTION_NAME_MAX} disabled={saving} aria-invalid={Boolean(nameError)} {...form.register("name")} />
                  <FieldDescription>Opcional. Le ayuda a reconocer el grupo en la tabla.</FieldDescription>
                  {nameError ? <FieldError errors={[nameError]} /> : null}
                </Field>
                <OptionsList value={options} disabled={saving} error={optionsError} onChange={setOptions} />
              </div>
            </ScrollArea>
            <ScrollArea className="max-md:shrink-0 max-md:border-t max-md:pt-6 md:border-l md:pl-5">
              <div className="p-1 md:pr-4">
                <FieldSet className="gap-3" data-invalid={Boolean(targetsError)}>
                  <FieldLegend variant="label" className="mb-0">
                    ¿Dónde aparece?
                  </FieldLegend>
                  <FieldDescription>Marque los campos o columnas donde el docente verá estas opciones. Si no marca ninguno, el docente no las verá.</FieldDescription>
                  {targets.length === 0 ? <FieldDescription>La plantilla no tiene campos que escriba el docente</FieldDescription> : null}
                  <div className="flex flex-col gap-3">
                    {groupsOf(targets).map((group) => (
                      <PlaceGroup key={group.title} group={group} marked={marked} disabled={saving} onToggle={toggle} onToggleGroup={toggleGroup} />
                    ))}
                  </div>
                  {targetsError ? <FieldError errors={[targetsError]} /> : null}
                </FieldSet>
              </div>
            </ScrollArea>
          </div>
          {formError ? <FeedbackAlert message={formError} /> : null}
          <FormDialogActions
            close={close}
            processing={saving}
            icon={Save}
            label="Guardar"
            secondary={
              <p className="self-center text-sm text-muted-foreground" aria-live="polite">
                {markedText(marked.length)}
              </p>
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
  const loaded = query.data !== undefined
  const loadError = !loaded && failedQuery(query) ? errorMessage(query.error, "No se pudo cargar el banco de opciones") : null
  const editable = lockReason === null
  const [isAddOpen, setAddOpen] = useModelOpen(addOpen, onAddOpenChange)
  const [editOpen, setEditOpen] = useState(false)
  const [session, setSession] = useState<{ round: number; entry: NamedOptionEntry | null }>({ round: 0, entry: null })
  const [removing, setRemoving] = useState<NamedOptionEntry | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [removeProcessing, setRemoveProcessing] = useState(false)
  const removingShown = useShownWhileClosing(removing)
  const dialogOpen = isAddOpen || editOpen
  const searchable = useCallback((entry: NamedOptionEntry) => [entry.name, ...entry.options, ...placesOf(entry, targets).map(placeName)], [targets])
  const sortColumns = useMemo(
    () =>
      ({
        label: { label: "Opciones", value: (entry: NamedOptionEntry) => entryLabel(entry) },
        places: { label: "Dónde aparece", value: (entry: NamedOptionEntry) => placesOf(entry, targets).map(placeName)[0] ?? "" },
      }) satisfies SortColumns<NamedOptionEntry>,
    [targets],
  )
  const filter = useClientFilter(entries, searchable)
  const sort = useTableSort(filter.items, sortColumns)
  const pagination = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`)

  useOpened(isAddOpen, () => setSession((current) => ({ round: current.round + 1, entry: null })))

  const setEntries = (update: (current: NamedOptionEntry[]) => NamedOptionEntry[]): void => {
    queryClient.setQueryData(bankQuery.queryKey, (current: OptionBank | undefined) => (current ? { ...current, entries: update(current.entries) } : current))
  }

  const openEdit = (entry: NamedOptionEntry): void => {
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

  const columns = editable ? 3 : 2

  return (
    <div className="flex flex-col gap-4">
      {loadError ? (
        <LoadErrorState message={loadError} onRetry={() => void query.refetch()} />
      ) : !loaded ? (
        <OptionBankSkeleton actions={editable} />
      ) : (
        <div className="flex flex-col gap-4">
          <ClientFilterBar filter={filter} inputId="option-bank-search" label="Buscar opciones" placeholder="Buscar opciones" sort={sort} />
          <Table label="Banco de opciones">
            <TableHeader>
              <TableRow>
                <SortableHead sort={sort} column="label">
                  Opciones
                </SortableHead>
                <SortableHead sort={sort} column="places">
                  Dónde aparece
                </SortableHead>
                {editable ? <TableHead className="text-center">Acciones</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {!pagination.items.length ? (
                <TableEmpty colSpan={columns}>{filter.active ? "Ninguna opción coincide con la búsqueda" : EMPTY_TEXT}</TableEmpty>
              ) : (
                pagination.items.map((entry) => (
                  <TableRow
                    key={entry.id}
                    className={editable ? clickableRowClass : undefined}
                    onClick={editable ? (event) => activateRow(event.nativeEvent, () => openEdit(entry)) : undefined}
                  >
                    <TableCell className="whitespace-normal">
                      <EntryOptions entry={entry} onOpen={editable ? () => openEdit(entry) : null} />
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <EntryTargets entry={entry} targets={targets} />
                    </TableCell>
                    {editable ? (
                      <TableCell className="cursor-default text-center" data-card-no-label="true" onClick={(event) => event.stopPropagation()}>
                        <IconTooltip label="Editar">
                          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Editar ${entryLabel(entry)}`} onClick={() => openEdit(entry)}>
                            <Pencil aria-hidden="true" />
                          </Button>
                        </IconTooltip>
                        <IconTooltip label="Eliminar">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-destructive-text hover:text-destructive-text"
                            aria-label={`Eliminar ${entryLabel(entry)}`}
                            onClick={() => askRemoval(entry)}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </IconTooltip>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <SortStatus sort={sort} />
          <TablePagination meta={pagination.meta} label="Paginación del banco de opciones" onPageChange={pagination.setPage} />
        </div>
      )}

      {editable ? (
        <EntryDialog
          key={session.round}
          open={dialogOpen}
          editing={session.entry}
          targets={targets}
          careerId={careerId}
          onOpenChange={changeDialog}
          onSaved={saved}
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
            <DialogTitle>¿Eliminar estas opciones?</DialogTitle>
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
