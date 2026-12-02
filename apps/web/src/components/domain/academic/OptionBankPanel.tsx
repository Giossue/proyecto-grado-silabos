"use client"

import { CheckCheck, Pencil, Plus, Save, Trash2, X } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useId, useRef, useState, type ClipboardEvent } from "react"
import { z } from "zod"
import { ApiError } from "@/api/client"
import { createOptionEntry, deleteOptionEntry, getOptionBank, optionBankKeys, updateOptionEntry, type OptionBank, type OptionBankEntry, type OptionTarget } from "@/api/option-bank"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { SERVER_ERROR, applyApiErrors, fieldMessage, serverMessage, useSchemaForm } from "@/lib/forms"
import { errorMessage, failedQuery } from "@/lib/queryClient"
import { toast } from "@/lib/toast"
import { OPTION_ENTRY_OPTIONS_MAX, OPTION_TEXT_MAX } from "@silabos/shared/lib/optionBank"

type OptionBankPanelProps = {
  careerId: string | null
  lockReason: string | null
  addOpen?: boolean
  onAddOpenChange?: (open: boolean) => void
}

type TargetGroup = { title: string; targets: OptionTarget[] }

const EMPTY_TEXT = "Todavía no hay opciones. Agregue las primeras para que los docentes las peguen en su sílabo."
const NO_ENTRIES: OptionBankEntry[] = []
const NO_TARGETS: OptionTarget[] = []
const SHOWN_OPTIONS = 2
const LONG_OPTION = 800
const SHORT_LABEL = 60
const shortText = (text: string): string => (text.length > SHORT_LABEL ? `${text.slice(0, SHORT_LABEL - 1)}…` : text)

const cleanOptions = (options: readonly string[]): string[] => [...new Set(options.map((option) => option.trim()).filter((option) => option !== ""))]

const entrySchema = z.object({
  options: z
    .array(z.string())
    .transform(cleanOptions)
    .pipe(
      z
        .array(z.string().max(OPTION_TEXT_MAX, `Cada opción admite hasta ${OPTION_TEXT_MAX} caracteres`))
        .min(1, "Escriba al menos una opción")
        .max(OPTION_ENTRY_OPTIONS_MAX, `Escriba hasta ${OPTION_ENTRY_OPTIONS_MAX} opciones`),
    ),
  targets: z.array(z.string()).min(1, "Marque al menos un campo donde aparecen las opciones"),
})

const optionCount = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

const pastedLines = (text: string): string[] =>
  text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line !== "")

const INTRO = "Textos que el docente puede pegar en su sílabo. Marque en qué campos aparecen."

export function OptionBankSkeleton({ actions = true }: { actions?: boolean }) {
  return (
    <div data-skeleton="option-bank" className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-5 w-full max-w-xl" />
      <LoadingSkeleton variant="table" rows={4} columns={actions ? 3 : 2} actions={actions} search={false} pagination={false} cellLines={[3, 2]} />
    </div>
  )
}

const groupsOf = (targets: readonly OptionTarget[]): TargetGroup[] => {
  const groups = new Map<string, OptionTarget[]>()
  for (const target of targets) groups.set(target.group, [...(groups.get(target.group) ?? []), target])
  return [...groups].map(([title, list]) => ({ title, targets: list }))
}

function EntryOptions({ entry }: { entry: OptionBankEntry }) {
  const rest = entry.options.length - SHOWN_OPTIONS
  return (
    <div className="flex flex-col gap-1">
      <ul className="flex list-disc flex-col gap-0.5 pl-4">
        {entry.options.slice(0, SHOWN_OPTIONS).map((option, index) => (
          <li key={index} className="line-clamp-2 whitespace-normal">
            {option}
          </li>
        ))}
      </ul>
      {rest > 0 ? <span className="text-sm text-muted-foreground">y {rest} más</span> : null}
    </div>
  )
}

function EntryTargets({ entry, targets }: { entry: OptionBankEntry; targets: readonly OptionTarget[] }) {
  const groups = groupsOf(targets.filter((target) => entry.targets.includes(target.id)))
  if (groups.length === 0) return <span className="text-muted-foreground">En ningún campo de la plantilla</span>
  return (
    <div className="flex flex-col gap-1.5">
      {groups.map((group) => (
        <div key={group.title} className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm text-muted-foreground">{group.title}:</span>
          {group.targets.map((target) => (
            <Badge key={target.id} variant="neutral" className="h-auto max-w-full whitespace-normal text-left">
              {target.label}
            </Badge>
          ))}
        </div>
      ))}
    </div>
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
    <FieldSet className="gap-2" data-invalid={Boolean(error)}>
      <FieldLegend variant="label" className="mb-0">
        Opciones
      </FieldLegend>
      <ol ref={list} className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li key={index} className="flex items-start gap-1">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Textarea
                value={row}
                rows={1}
                aria-label={`Opción ${index + 1}`}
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
      <IconTooltip label="Agregar otra opción">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Agregar otra opción"
          className="self-start"
          disabled={disabled || rows.length >= OPTION_ENTRY_OPTIONS_MAX}
          onClick={add}
        >
          <Plus aria-hidden="true" />
        </Button>
      </IconTooltip>
      {error ? <FieldError errors={[error]} /> : null}
    </FieldSet>
  )
}

type EntryDialogProps = {
  open: boolean
  editing: OptionBankEntry | null
  targets: readonly OptionTarget[]
  careerId: string | null
  onOpenChange: (open: boolean) => void
  onSaved: (entry: OptionBankEntry, created: boolean) => void
}

function EntryDialog({ open, editing, targets, careerId, onOpenChange, onSaved }: EntryDialogProps) {
  const fieldId = useId()
  const form = useSchemaForm(entrySchema, { defaultValues: { options: editing ? [...editing.options] : [""], targets: editing?.targets ?? [] } })
  const options = form.watch("options") ?? []
  const marked = form.watch("targets") ?? []
  const optionsError = fieldMessage(form.formState.errors, "options")
  const targetsError = fieldMessage(form.formState.errors, "targets")
  const formError = serverMessage(form.formState.errors)
  const saving = form.formState.isSubmitting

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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar opciones" : "Agregar opciones"}</DialogTitle>
          <DialogDescription>El docente las pega en los campos que marque y las puede cambiar</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(event) => void save(event)} noValidate>
          <OptionsList value={options} disabled={saving} error={optionsError} onChange={setOptions} />
          <FieldSet className="gap-3" data-invalid={Boolean(targetsError)}>
            <FieldLegend variant="label" className="mb-0">
              ¿Dónde aparece?
            </FieldLegend>
            <FieldDescription>Marque los campos o columnas donde el docente verá estas opciones</FieldDescription>
            {targets.length === 0 ? <FieldDescription>La plantilla no tiene campos que escriba el docente</FieldDescription> : null}
            {groupsOf(targets).map((group) => {
              const all = group.targets.every((target) => marked.includes(target.id))
              return (
                <FieldSet key={group.title} className="gap-2">
                  <FieldLegend variant="label" className="mb-0 font-semibold">
                    {group.title}
                  </FieldLegend>
                  <Button type="button" variant="ghost" size="sm" className="w-fit" disabled={saving} onClick={() => toggleGroup(group, !all)}>
                    <CheckCheck data-icon="inline-start" aria-hidden="true" />
                    {all ? "Quitar todo el grupo" : "Marcar todo el grupo"}
                  </Button>
                  <div className="flex flex-col gap-2">
                    {group.targets.map((target) => (
                      <Field key={target.id} orientation="horizontal">
                        <Checkbox
                          id={`${fieldId}-${target.id}`}
                          checked={marked.includes(target.id)}
                          disabled={saving}
                          onCheckedChange={(value) => toggle(target.id, value === true)}
                        />
                        <FieldLabel htmlFor={`${fieldId}-${target.id}`} className="font-normal">
                          {target.label}
                        </FieldLabel>
                      </Field>
                    ))}
                  </div>
                </FieldSet>
              )
            })}
            {targetsError ? <FieldError errors={[targetsError]} /> : null}
          </FieldSet>
          {formError ? <FeedbackAlert message={formError} /> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={saving}>
              {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
              Guardar
            </Button>
          </DialogFooter>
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
  const loaded = query.data !== undefined
  const loadError = !loaded && failedQuery(query) ? errorMessage(query.error, "No se pudo cargar el banco de opciones") : null
  const editable = lockReason === null
  const [isAddOpen, setAddOpen] = useModelOpen(addOpen, onAddOpenChange)
  const [editOpen, setEditOpen] = useState(false)
  const [session, setSession] = useState<{ round: number; entry: OptionBankEntry | null }>({ round: 0, entry: null })
  const [removing, setRemoving] = useState<OptionBankEntry | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [removeProcessing, setRemoveProcessing] = useState(false)
  const removingShown = useShownWhileClosing(removing)
  const dialogOpen = isAddOpen || editOpen

  useOpened(isAddOpen, () => setSession((current) => ({ round: current.round + 1, entry: null })))

  const setEntries = (update: (current: OptionBankEntry[]) => OptionBankEntry[]): void => {
    queryClient.setQueryData(bankQuery.queryKey, (current: OptionBank | undefined) => (current ? { ...current, entries: update(current.entries) } : current))
  }

  const openEdit = (entry: OptionBankEntry): void => {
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

  const saved = (entry: OptionBankEntry, created: boolean): void => {
    setEntries((current) => (created ? [...current, entry] : current.map((item) => (item.id === entry.id ? entry : item))))
    closeDialog()
  }

  const askRemoval = (entry: OptionBankEntry): void => {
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
        <>
          <p className="text-muted-foreground">{INTRO}</p>
          <Table label="Banco de opciones" style={{ tableLayout: "fixed" }}>
            <TableHeader>
              <TableRow>
                <TableHead style={{ width: "50%" }}>Opciones</TableHead>
                <TableHead>Dónde aparece</TableHead>
                {editable ? <TableHead className="text-center" style={{ width: "6rem" }}>Acciones</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.length === 0 ? (
                <TableEmpty colSpan={columns}>{EMPTY_TEXT}</TableEmpty>
              ) : (
                entries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="whitespace-normal align-top">
                      <EntryOptions entry={entry} />
                    </TableCell>
                    <TableCell className="whitespace-normal align-top">
                      <EntryTargets entry={entry} targets={targets} />
                    </TableCell>
                    {editable ? (
                      <TableCell className="text-center" data-card-no-label="true">
                        <IconTooltip label="Editar">
                          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Editar ${shortText(entry.options[0] ?? "")}`} onClick={() => openEdit(entry)}>
                            <Pencil aria-hidden="true" />
                          </Button>
                        </IconTooltip>
                        <IconTooltip label="Eliminar">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-destructive-text hover:text-destructive-text"
                            aria-label={`Eliminar ${shortText(entry.options[0] ?? "")}`}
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
        </>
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
              Se quitan {optionCount(removingShown?.options.length ?? 0)}, desde «{shortText(removingShown?.options[0] ?? "")}». Los docentes dejarán de verlas. Lo que ya pegaron en
              sus sílabos se queda.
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
