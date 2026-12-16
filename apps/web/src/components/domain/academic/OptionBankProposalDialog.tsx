"use client"

import { Pencil, Plus, RotateCcw, Sparkles } from "lucide-react"
import { useQuery } from "@tanstack/react-query"
import { useId, useState } from "react"
import { z } from "zod"
import { createOptionEntry, getOptionBankProposal, requestOptionBankProposal, type NamedOptionEntry, type OptionEntryInput, type OptionSubject, type OptionTarget, type ProposedGroup } from "@/api/option-bank"
import { EntryDialog, optionCount, scopeText } from "@/components/domain/academic/OptionBankPanel"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FileDropzone } from "@/components/domain/FileDropzone"
import { FormDialog } from "@/components/domain/FormDialog"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { applyApiErrors, fieldMessage, SERVER_ERROR, serverMessage, useSchemaForm } from "@/lib/forms"
import { errorMessage } from "@/lib/queryClient"
import { toast } from "@/lib/toast"
import { coordinationSupportDocumentsQuery } from "@/queries/supportDocuments"

const TITLE = "Proponer con IA"
const REQUEST_MAX = 500
const MAX_BYTES = 20 * 1024 * 1024
const POLL_MS = 2500

type Item = ProposedGroup & { key: string; checked: boolean }
type Review = { id: string; items: Item[] }

const requestSchema = z
  .object({
    documents: z.array(z.string()),
    file: z.custom<File | null>((value) => value === null || value instanceof File),
    request: z.string().trim().min(1, "Escriba las indicaciones para la IA").max(REQUEST_MAX, `Escriba hasta ${REQUEST_MAX} caracteres`),
  })
  .superRefine((value, context) => {
    if (value.documents.length === 0 && value.file === null) context.addIssue({ code: "custom", path: ["documents"], message: "Marque un documento o suba un archivo" })
  })

const groupCount = (count: number): string => (count === 1 ? "1 grupo" : `${count} grupos`)
const placesText = (count: number): string => (count === 0 ? "En ningún campo" : count === 1 ? "En 1 campo" : `En ${count} campos`)
const itemsOf = (id: string, groups: readonly ProposedGroup[]): Item[] => groups.map((group, index) => ({ ...group, key: `${id}-${index}`, checked: true }))

type OptionBankProposalDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  targets: readonly OptionTarget[]
  subjects: readonly OptionSubject[]
  onAdded: (entries: NamedOptionEntry[]) => void
}

export function OptionBankProposalDialog({ open, onOpenChange, targets, subjects, onAdded }: OptionBankProposalDialogProps) {
  const [proposalId, setProposalId] = useState<string | null>(null)
  const proposalQuery = useQuery({
    queryKey: ["option-bank-proposal", proposalId],
    queryFn: () => getOptionBankProposal(proposalId!),
    enabled: proposalId !== null,
    refetchInterval: (query) => (query.state.data?.proposal.state === "pendiente" || query.state.data === undefined ? POLL_MS : false),
  })
  const proposal = proposalId === null ? null : (proposalQuery.data?.proposal ?? null)
  const waiting = proposalId !== null && (proposal === null || proposal.state === "pendiente") && !proposalQuery.isError
  const failure = proposalId !== null && proposalQuery.isError ? errorMessage(proposalQuery.error, "No se pudo consultar la propuesta") : proposal?.state === "fallida" ? proposal.error : null
  const ready = proposal?.state === "lista" ? proposal : null
  const description = ready ? "Marque los grupos que quiere agregar; puede editarlos antes" : waiting ? "La IA está trabajando" : "La IA lee sus documentos y le propone grupos de opciones"

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} showTrigger={false} triggerLabel={TITLE} title={TITLE} description={description} compact fit>
      {({ close }) =>
        ready ? (
          <ProposalReview key={ready.id} id={ready.id} groups={ready.groups} targets={targets} subjects={subjects} close={close} onAgain={() => setProposalId(null)} onAdded={onAdded} />
        ) : waiting ? (
          <ProposalWaiting close={close} />
        ) : (
          <ProposalRequestForm failure={failure} close={close} onRequested={setProposalId} />
        )
      }
    </FormDialog>
  )
}

function ProposalWaiting({ close }: { close: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-10 text-center">
        <Spinner className="size-6" />
        <p className="font-medium">La IA está leyendo los documentos</p>
        <p className="max-w-md text-sm text-muted-foreground">Puede tardar uno o dos minutos. Si cierra esta ventana, la propuesta sigue y la ve al volver a abrirla.</p>
      </div>
      <FormDialogActions close={close} closeOnly />
    </div>
  )
}

function ProposalRequestForm({ failure, close, onRequested }: { failure: string | null; close: () => void; onRequested: (id: string) => void }) {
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
      applyApiErrors(form.setError, reason, { fallback: "No se pudo pedir la propuesta", aliases: { process: SERVER_ERROR, proposal: SERVER_ERROR } })
    }
  })

  return (
    <form className="flex flex-col gap-6" onSubmit={(event) => void submit(event)} noValidate>
      {failure ? <FeedbackAlert message={failure} /> : null}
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
          placeholder="Por ejemplo: proponga habilidades blandas y metodologías activas para los primeros ciclos"
          {...form.register("request")}
        />
        {requestError ? <FieldError errors={[requestError]} /> : null}
      </Field>
      {formError ? <FeedbackAlert message={formError} /> : null}
      <FormDialogActions close={close} processing={sending} icon={Sparkles} label="Proponer" />
    </form>
  )
}

type ProposalReviewProps = {
  id: string
  groups: readonly ProposedGroup[]
  targets: readonly OptionTarget[]
  subjects: readonly OptionSubject[]
  close: () => void
  onAgain: () => void
  onAdded: (entries: NamedOptionEntry[]) => void
}

function ProposalReview({ id, groups, targets, subjects, close, onAgain, onAdded }: ProposalReviewProps) {
  const [review, setReview] = useState<Review>(() => ({ id, items: itemsOf(id, groups) }))
  const [editing, setEditing] = useState<Item | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const items = review.items
  const checked = items.filter((item) => item.checked)

  const change = (key: string, update: Partial<Item>): void => setReview((current) => ({ ...current, items: current.items.map((item) => (item.key === key ? { ...item, ...update } : item)) }))
  const keep = (input: OptionEntryInput): void => {
    if (editing === null) return
    change(editing.key, { name: input.name ?? editing.name, options: input.options, targets: input.targets, cycles: input.cycles, subjects: input.subjects })
    setEditing(null)
  }

  const add = async (): Promise<void> => {
    if (checked.length === 0) return setError("Marque al menos un grupo")
    setSaving(true)
    setError(null)
    const added: NamedOptionEntry[] = []
    const failed: string[] = []
    for (const item of checked) {
      try {
        added.push((await createOptionEntry({ name: item.name, options: item.options, targets: item.targets, cycles: item.cycles, subjects: item.subjects }, null)).entry)
        setReview((current) => ({ ...current, items: current.items.filter((candidate) => candidate.key !== item.key) }))
      } catch (reason) {
        failed.push(`«${item.name}»: ${errorMessage(reason, "no se pudo agregar")}`)
      }
    }
    setSaving(false)
    if (added.length > 0) onAdded(added)
    if (failed.length > 0) return setError(`No se agregaron: ${failed.join("; ")}`)
    toast.success(added.length === 1 ? "1 grupo agregado." : `${added.length} grupos agregados.`)
    onAgain()
    close()
  }

  return (
    <>
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void add()
      }}
      noValidate
    >
      <ul aria-label="Grupos propuestos" className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.key} className="flex items-start gap-3 rounded-lg border p-3">
            <Checkbox id={item.key} className="mt-1" checked={item.checked} disabled={saving} onCheckedChange={(value) => change(item.key, { checked: value === true })} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <label htmlFor={item.key} className="font-medium break-words">
                {item.name}
              </label>
              <p className="text-sm text-muted-foreground">
                {optionCount(item.options.length)} · {placesText(item.targets.length)} · {scopeText(item)}
              </p>
              <p className="line-clamp-2 text-sm break-words">{item.options.join(" · ")}</p>
            </div>
            <Button type="button" variant="outline" size="sm" aria-label={`Editar ${item.name}`} disabled={saving} onClick={() => setEditing(item)}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              Editar
            </Button>
          </li>
        ))}
      </ul>
      {error ? <FeedbackAlert message={error} /> : null}
      <FormDialogActions
        close={close}
        processing={saving}
        icon={Plus}
        label={checked.length === 0 ? "Agregar" : `Agregar ${groupCount(checked.length)}`}
        secondary={
          <Button type="button" variant="outline" disabled={saving} onClick={onAgain}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            Pedir otra propuesta
          </Button>
        }
      />
    </form>
      {editing ? (
        <EntryDialog
          key={editing.key}
          open
          editing={{ id: editing.key, name: editing.name, options: editing.options, targets: editing.targets, cycles: editing.cycles, subjects: editing.subjects }}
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
