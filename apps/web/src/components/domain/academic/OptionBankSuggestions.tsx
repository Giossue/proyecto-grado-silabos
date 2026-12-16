"use client"

import { Check, Pencil, RotateCcw, Sparkles, X } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useId, useState } from "react"
import { z } from "zod"
import {
  createOptionEntry,
  getOptionBankProposal,
  optionBankKeys,
  requestOptionBankProposal,
  type NamedOptionEntry,
  type OptionBank,
  type OptionEntryInput,
  type OptionSubject,
  type OptionTarget,
  type ProposedGroup,
} from "@/api/option-bank"
import { EntryDialog, optionCount, scopeText } from "@/components/domain/academic/OptionBankPanel"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FileDropzone } from "@/components/domain/FileDropzone"
import { FormDialog } from "@/components/domain/FormDialog"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { applyApiErrors, fieldMessage, SERVER_ERROR, serverMessage, useSchemaForm } from "@/lib/forms"
import { errorMessage } from "@/lib/queryClient"
import { toast } from "@/lib/toast"
import { coordinationSupportDocumentsQuery } from "@/queries/supportDocuments"

export const SUGGEST_LABEL = "Sugerir grupos"
const REQUEST_MAX = 500
const MAX_BYTES = 20 * 1024 * 1024
const POLL_MS = 2500
const STORAGE_KEY = "option-bank-suggestions"
const WAITING_CARDS = 3
const CARD = "h-full min-w-0 border border-dashed border-muted-foreground/45 bg-transparent shadow-none ring-0"

/** The proposal shown as cards and the indexes of its groups already accepted or discarded. */
type Shown = { id: string; done: number[] }

const requestSchema = z
  .object({
    documents: z.array(z.string()),
    file: z.custom<File | null>((value) => value === null || value instanceof File),
    request: z.string().trim().min(1, "Escriba las indicaciones para la IA").max(REQUEST_MAX, `Escriba hasta ${REQUEST_MAX} caracteres`),
  })
  .superRefine((value, context) => {
    if (value.documents.length === 0 && value.file === null) context.addIssue({ code: "custom", path: ["documents"], message: "Marque un documento o suba un archivo" })
  })

const placesText = (count: number): string => (count === 0 ? "En ningún campo" : count === 1 ? "En 1 campo" : `En ${count} campos`)

const storedShown = (): Shown | null => {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Shown | null
    return value && typeof value.id === "string" && Array.isArray(value.done) ? value : null
  } catch {
    return null
  }
}

const storeShown = (value: Shown | null): void => {
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    return
  }
}

type OptionBankSuggestionsProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  targets: readonly OptionTarget[]
  subjects: readonly OptionSubject[]
}

/** «Sugerir grupos»: the AI reads documents and its groups appear as cards above the bank, each accepted, edited or discarded. */
export function OptionBankSuggestions({ open, onOpenChange, targets, subjects }: OptionBankSuggestionsProps) {
  const queryClient = useQueryClient()
  const [shown, setShownState] = useState<Shown | null>(storedShown)
  const [editing, setEditing] = useState<{ index: number; group: ProposedGroup } | null>(null)
  const [saving, setSaving] = useState<number | null>(null)
  const [problems, setProblems] = useState<Record<number, string>>({})

  const setShown = (value: Shown | null): void => {
    storeShown(value)
    setShownState(value)
    setProblems({})
  }

  const proposalQuery = useQuery({
    queryKey: ["option-bank-proposal", shown?.id ?? null],
    queryFn: () => getOptionBankProposal(shown!.id),
    enabled: shown !== null,
    refetchInterval: (query) => (query.state.data?.proposal.state === "pendiente" || query.state.data === undefined ? POLL_MS : false),
  })
  const proposal = shown === null ? null : (proposalQuery.data?.proposal ?? null)
  const waiting = shown !== null && (proposal === null || proposal.state === "pendiente") && !proposalQuery.isError
  const failure = shown !== null && proposalQuery.isError ? errorMessage(proposalQuery.error, "No se pudieron consultar las sugerencias") : proposal?.state === "fallida" ? proposal.error : null
  const groups = proposal?.state === "lista" ? proposal.groups.map((group, index) => ({ group, index })).filter(({ index }) => !shown?.done.includes(index)) : []
  const nothing = proposal?.state === "lista" && proposal.groups.length === 0

  const finish = (index: number): void => {
    if (!shown) return
    const done = [...shown.done, index]
    setShown(proposal && done.length >= proposal.groups.length ? null : { ...shown, done })
  }

  const accept = async (index: number, group: ProposedGroup): Promise<void> => {
    setSaving(index)
    setProblems((current) => ({ ...current, [index]: "" }))
    try {
      const { entry, message } = await createOptionEntry({ name: group.name, options: group.options, targets: group.targets, cycles: group.cycles, subjects: group.subjects }, null)
      queryClient.setQueryData(optionBankKeys.bank(null), (current: OptionBank | undefined) => (current ? { ...current, entries: [...current.entries, entry as NamedOptionEntry] } : current))
      toast.success(message)
      finish(index)
    } catch (reason) {
      setProblems((current) => ({ ...current, [index]: errorMessage(reason, "No se pudo agregar el grupo") }))
    } finally {
      setSaving(null)
    }
  }

  const keep = (input: OptionEntryInput): void => {
    if (editing === null) return
    const { index, group } = editing
    setEditing(null)
    void accept(index, { ...group, name: input.name ?? group.name, options: input.options, targets: input.targets, cycles: input.cycles, subjects: input.subjects })
  }

  const again = (): void => {
    setShown(null)
    onOpenChange(true)
  }

  const showSection = waiting || failure !== null || nothing || groups.length > 0

  return (
    <>
      <FormDialog open={open} onOpenChange={onOpenChange} showTrigger={false} triggerLabel={SUGGEST_LABEL} title={SUGGEST_LABEL} description="La IA lee sus documentos y le sugiere grupos de opciones" compact fit>
        {({ close }) => (
          <SuggestForm
            close={close}
            onRequested={(id) => {
              setShown({ id, done: [] })
              close()
            }}
          />
        )}
      </FormDialog>
      {showSection ? (
        <section aria-label="Sugerencias de la IA" className="flex flex-col gap-3" data-suggestions>
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-medium">
              <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
              Sugerencias de la IA
            </h2>
            {groups.length > 1 ? (
              <Button type="button" variant="ghost" size="sm" disabled={saving !== null} onClick={() => setShown(null)}>
                <X data-icon="inline-start" aria-hidden="true" />
                Descartar todas
              </Button>
            ) : null}
          </div>
          {failure !== null || nothing ? (
            <Alert variant={failure ? "destructive" : "default"}>
              <AlertDescription className="flex flex-col gap-3">
                <p>{failure ?? "La IA no encontró grupos nuevos para sugerir"}</p>
                <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={again}>
                  <RotateCcw data-icon="inline-start" aria-hidden="true" />
                  Intentar de nuevo
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setShown(null)}>
                  <X data-icon="inline-start" aria-hidden="true" />
                  Cerrar
                </Button>
                </div>
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {waiting ? (
                <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner />
                  La IA está leyendo los documentos. Puede tardar uno o dos minutos.
                </p>
              ) : null}
              <ul aria-label="Grupos sugeridos" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {waiting
                  ? Array.from({ length: WAITING_CARDS }, (_, card) => (
                      <li key={card} className="min-w-0">
                        <Card className={CARD} aria-hidden="true">
                          <CardHeader className="gap-2">
                            <Skeleton className="h-5 w-2/3" />
                            <Skeleton className="h-4 w-1/2" />
                            <Skeleton className="h-8 w-full" />
                          </CardHeader>
                        </Card>
                      </li>
                    ))
                  : groups.map(({ group, index }) => (
                      <li key={index} className="min-w-0">
                        <SuggestionCard
                          group={group}
                          busy={saving === index}
                          disabled={saving !== null}
                          problem={problems[index] || null}
                          onAccept={() => void accept(index, group)}
                          onEdit={() => setEditing({ index, group })}
                          onDiscard={() => finish(index)}
                        />
                      </li>
                    ))}
              </ul>
            </>
          )}
        </section>
      ) : null}
      {editing ? (
        <EntryDialog
          key={`${shown?.id ?? ""}-${editing.index}`}
          open
          editing={{ id: `${shown?.id ?? ""}-${editing.index}`, ...editing.group }}
          targets={targets}
          subjects={subjects}
          careerId={null}
          onOpenChange={(value) => (value ? undefined : setEditing(null))}
          onSaved={() => setEditing(null)}
          keep={keep}
        />
      ) : null}
    </>
  )
}

type SuggestionCardProps = {
  group: ProposedGroup
  busy: boolean
  disabled: boolean
  problem: string | null
  onAccept: () => void
  onEdit: () => void
  onDiscard: () => void
}

function SuggestionCard({ group, busy, disabled, problem, onAccept, onEdit, onDiscard }: SuggestionCardProps) {
  return (
    <Card className={CARD} data-suggestion>
      <CardHeader className="flex h-full flex-col gap-2">
        <h3 className="font-heading leading-snug font-medium break-words">{group.name}</h3>
        <p className="text-sm text-muted-foreground">
          {optionCount(group.options.length)} · {placesText(group.targets.length)} · {scopeText(group)}
        </p>
        <p className="line-clamp-2 text-sm break-words">{group.options.join(" · ")}</p>
        {problem ? <FeedbackAlert message={problem} /> : null}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button type="button" size="sm" aria-label={`Aceptar ${group.name}`} disabled={disabled} onClick={onAccept}>
            {busy ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden="true" />}
            Aceptar
          </Button>
          <Button type="button" variant="outline" size="sm" aria-label={`Editar ${group.name}`} disabled={disabled} onClick={onEdit}>
            <Pencil data-icon="inline-start" aria-hidden="true" />
            Editar
          </Button>
          <Button type="button" variant="ghost" size="sm" aria-label={`Descartar ${group.name}`} disabled={disabled} onClick={onDiscard}>
            <X data-icon="inline-start" aria-hidden="true" />
            Descartar
          </Button>
        </div>
      </CardHeader>
    </Card>
  )
}

function SuggestForm({ close, onRequested }: { close: () => void; onRequested: (id: string) => void }) {
  const requestId = useId()
  const documentsQuery = useQuery(coordinationSupportDocumentsQuery())
  const documents = documentsQuery.data?.data ?? []
  const form = useSchemaForm(requestSchema, { defaultValues: { documents: [], file: null, request: "" } })
  const chosen = form.watch("documents") ?? []
  const file = form.watch("file") ?? null
  const documentsError = fieldMessage(form.formState.errors, "documents")
  const fileError = fieldMessage(form.formState.errors, "file")
  const requestError = fieldMessage(form.formState.errors, "request")
  const formError = serverMessage(form.formState.errors)
  const sending = form.formState.isSubmitting

  const toggle = (id: string, value: boolean): void => {
    form.setValue("documents", value ? [...chosen, id] : chosen.filter((item) => item !== id))
    form.clearErrors("documents")
  }
  const pickFile = (next: File | null): void => {
    form.setValue("file", next)
    form.clearErrors(["file", "documents"])
  }

  const submit = form.handleSubmit(async (input) => {
    try {
      const { proposal } = await requestOptionBankProposal({ documents: input.documents, file: input.file, request: input.request.trim() })
      onRequested(proposal.id)
    } catch (reason) {
      applyApiErrors(form.setError, reason, { fallback: "No se pudieron pedir las sugerencias", aliases: { process: SERVER_ERROR, proposal: SERVER_ERROR } })
    }
  })

  return (
    <form className="flex flex-col gap-6" onSubmit={(event) => void submit(event)} noValidate>
      <FieldSet className="gap-3" data-invalid={Boolean(documentsError || fileError)}>
        <FieldLegend variant="label" className="mb-0">
          ¿Qué debe leer la IA?
        </FieldLegend>
        {documentsQuery.isPending ? (
          <Spinner aria-label="Cargando documentos" />
        ) : documents.length > 0 ? (
          <ul aria-label="Documentos de apoyo" className="flex flex-col divide-y rounded-lg border">
            {documents.map((document) => (
              <li key={document.id}>
                <Field orientation="horizontal" className="px-3 py-2.5">
                  <Checkbox id={`proposal-document-${document.id}`} checked={chosen.includes(document.id)} disabled={sending} onCheckedChange={(value) => toggle(document.id, value === true)} />
                  <FieldLabel htmlFor={`proposal-document-${document.id}`} className="font-normal">
                    {document.title}
                  </FieldLabel>
                </Field>
              </li>
            ))}
          </ul>
        ) : null}
        <FieldLabel htmlFor="option-bank-proposal-file" className="sr-only">
          Archivo
        </FieldLabel>
        <FileDropzone
          value={file}
          onValueChange={pickFile}
          inputId="option-bank-proposal-file"
          kind="document"
          maxBytes={MAX_BYTES}
          disabled={sending}
          invalid={Boolean(fileError)}
          onValidationError={(message) => (message ? form.setError("file", { type: "client", message }) : form.clearErrors("file"))}
        />
        {documentsError ? <FieldError errors={[documentsError]} /> : null}
        {fileError ? <FieldError errors={[fileError]} /> : null}
      </FieldSet>
      <Field data-invalid={Boolean(requestError)}>
        <FieldLabel htmlFor={requestId}>Indicaciones</FieldLabel>
        <Textarea
          id={requestId}
          rows={3}
          maxLength={REQUEST_MAX}
          disabled={sending}
          aria-invalid={Boolean(requestError)}
          placeholder="Por ejemplo: sugiera habilidades blandas y metodologías activas para los primeros ciclos"
          {...form.register("request")}
        />
        {requestError ? <FieldError errors={[requestError]} /> : null}
      </Field>
      {formError ? <FeedbackAlert message={formError} /> : null}
      <FormDialogActions close={close} processing={sending} icon={Sparkles} label="Sugerir" />
    </form>
  )
}
