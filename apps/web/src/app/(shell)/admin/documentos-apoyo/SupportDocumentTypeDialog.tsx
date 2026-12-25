"use client"

import { FileText, ListX, RefreshCw, Save, Undo2 } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import { useState, type FormEvent } from "react"
import { createSupportDocumentType, institutionalFilePath, updateSupportDocumentType, uploadSupportDocument, type SupportDocumentType, type SupportDocumentTypeInput } from "@/api/support-documents"
import { SUPPORT_FILE_HINT, SUPPORT_FILE_MAX_BYTES, supportFileFailure } from "@/components/domain/academic/SupportDocumentFile"
import { supportDocumentSize } from "@/components/domain/academic/supportDocumentViewer"
import { DialogActions } from "@/components/domain/DialogActions"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FileDropzone } from "@/components/domain/FileDropzone"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { Attachment, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from "@/components/ui/attachment"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { applyApiErrors, fieldMessage, serverMessage, useSchemaForm } from "@/lib/forms"
import { toast } from "@/lib/toast"
import { withoutFinalPeriod } from "@/lib/utils"
import { notificationKeys } from "@/queries/notifications"
import { supportDocumentKeys } from "@/queries/supportDocuments"
import { supportDocumentTypeSchema, SUPPORT_TYPE_HINT_MAX, SUPPORT_TYPE_NAME_MAX } from "@silabos/shared/schemas/academic"

const OWNERS = [
  { value: "carrera", label: "Coordinación" },
  { value: "institucion", label: "Administración" },
]

type TypeFormProps = { type: SupportDocumentType | null; close: () => void; onRemove: (type: SupportDocumentType) => void }

function TypeForm({ type, close, onRemove }: TypeFormProps) {
  const queryClient = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [savedId, setSavedId] = useState(type?.id ?? null)
  const form = useSchemaForm(supportDocumentTypeSchema(), {
    defaultValues: { name: type?.name ?? "", hint: type?.hint ?? "", institutional: type?.institutional ?? false },
  })
  const { name, hint, institutional } = form.watch()
  const errors = form.formState.errors
  const nameError = fieldMessage(errors, "name")
  const hintError = fieldMessage(errors, "hint")
  const ownerError = fieldMessage(errors, "institutional")
  const failure = serverMessage(errors)
  const stored = type?.institutional ? type.document : null
  const asksFile = institutional === true && (stored !== null || !type?.files)
  const processing = form.formState.isSubmitting

  const refresh = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: supportDocumentKeys.all })
    void queryClient.invalidateQueries({ queryKey: notificationKeys.pending() })
  }

  const store = async (input: SupportDocumentTypeInput): Promise<{ id: string; message: string }> => {
    if (savedId !== null) return { id: savedId, message: (await updateSupportDocumentType(savedId, input)).message }
    const { message, type: created } = await createSupportDocumentType(input)
    setSavedId(created.id)
    return { id: created.id, message }
  }

  const upload = async (id: string): Promise<boolean> => {
    if (!asksFile || file === null) return true
    setFileError(null)
    try {
      await uploadSupportDocument(institutionalFilePath(id), file)
      return true
    } catch (reason) {
      setFileError(`Los datos se guardaron, pero el PDF no se subió. ${supportFileFailure(reason, "Inténtelo de nuevo")}`)
      return false
    }
  }

  const toggleReplacing = (value: boolean): void => {
    setReplacing(value)
    setFile(null)
    setFileError(null)
  }

  const missesFile = (): boolean => {
    if (!asksFile || file !== null || stored !== null) return false
    setFileError((current) => current ?? "El archivo PDF es obligatorio")
    return true
  }

  const save = form.handleSubmit(async (values) => {
    if (missesFile()) return
    const input = { name: values.name ?? "", hint: values.hint ?? "", institutional: values.institutional === true }
    try {
      const { id, message } = await store(input)
      const uploaded = await upload(id)
      await refresh()
      if (!uploaded) return
      close()
      toast.success(withoutFinalPeriod(message))
    } catch (reason) {
      applyApiErrors(form.setError, reason, { fallback: "No se pudo guardar el documento" })
    }
  }, () => void missesFile())

  return (
    <form data-testid="support-document-type-form" onSubmit={(event: FormEvent) => void save(event)} noValidate>
      <FieldGroup>
        {failure ? <FeedbackAlert message={failure} /> : null}
        <Field data-invalid={Boolean(nameError)}>
          <FieldLabel htmlFor="support-type-name" required>
            Nombre
          </FieldLabel>
          <Input
            id="support-type-name"
            value={name ?? ""}
            maxLength={SUPPORT_TYPE_NAME_MAX}
            placeholder="Ej: Proyecto de carrera"
            autoComplete="off"
            aria-invalid={Boolean(nameError)}
            onChange={(event) => {
              form.setValue("name", event.target.value)
              form.clearErrors("name")
            }}
          />
          {nameError ? <FieldError errors={[nameError]} /> : null}
        </Field>
        <Field data-invalid={Boolean(hintError)}>
          <FieldLabel htmlFor="support-type-hint" required>
            Indicación
          </FieldLabel>
          <Textarea
            id="support-type-hint"
            value={hint ?? ""}
            rows={2}
            maxLength={SUPPORT_TYPE_HINT_MAX}
            placeholder="Ej: El proyecto vigente de la carrera"
            aria-invalid={Boolean(hintError)}
            onChange={(event) => {
              form.setValue("hint", event.target.value)
              form.clearErrors("hint")
            }}
          />
          {hintError ? <FieldError errors={[hintError]} /> : null}
        </Field>
        <Field data-invalid={Boolean(ownerError)}>
          <FieldTitle>Responsable de la carga</FieldTitle>
          <Tabs
            value={institutional ? "institucion" : "carrera"}
            onValueChange={(value) => {
              form.setValue("institutional", value === "institucion")
              setFileError(null)
              form.clearErrors("institutional")
            }}
          >
            <TabsList className="justify-start" aria-label="Responsable de la carga">
              {OWNERS.map((owner) => (
                <TabsTrigger key={owner.value} value={owner.value} className="px-3">
                  {owner.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {ownerError ? <FieldError errors={[ownerError]} /> : null}
        </Field>
        {asksFile ? (
          <Field data-invalid={Boolean(fileError)}>
            {stored !== null && !replacing ? (
              <>
                <FieldTitle>Archivo PDF</FieldTitle>
                <div className="flex min-w-0 items-center gap-3">
                  <Attachment className="grid w-auto min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)]">
                    <AttachmentMedia>
                      <FileText aria-hidden="true" />
                    </AttachmentMedia>
                    <AttachmentContent>
                      <AttachmentTitle>{stored.file_name}</AttachmentTitle>
                      <AttachmentDescription>{`${supportDocumentSize(stored.size)} · Subido el ${formatDateDisplay(stored.uploaded_at, { dateStyle: "medium" })}`}</AttachmentDescription>
                    </AttachmentContent>
                  </Attachment>
                  <Button type="button" variant="outline" disabled={processing} onClick={() => toggleReplacing(true)}>
                    <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    Actualizar
                  </Button>
                </div>
              </>
            ) : (
              <>
                <FieldLabel htmlFor="support-type-file" required={stored === null}>
                  Archivo PDF
                </FieldLabel>
                <FileDropzone
                  value={file}
                  onValueChange={setFile}
                  onValidationError={setFileError}
                  inputId="support-type-file"
                  required={stored === null}
                  maxBytes={SUPPORT_FILE_MAX_BYTES}
                  disabled={processing}
                  invalid={Boolean(fileError)}
                  state={processing ? "uploading" : "idle"}
                  hint={SUPPORT_FILE_HINT}
                />
                {stored !== null ? (
                  <div>
                    <Button type="button" variant="outline" size="sm" disabled={processing} onClick={() => toggleReplacing(false)}>
                      <Undo2 data-icon="inline-start" aria-hidden="true" />
                      Conservar el archivo actual
                    </Button>
                  </div>
                ) : null}
              </>
            )}
            {fileError ? <FieldError role="alert" errors={[fileError]} /> : null}
          </Field>
        ) : null}
        <FormDialogActions
          label="Guardar"
          icon={Save}
          close={close}
          processing={processing}
          secondary={type ? <DialogActions actions={[{ key: "remove", label: "Quitar de la lista", icon: ListX, destructive: true }]} onSelect={() => onRemove(type)} /> : undefined}
        />
      </FieldGroup>
    </form>
  )
}

type SupportDocumentTypeDialogProps = { type: SupportDocumentType | null; open: boolean; onOpenChange: (open: boolean) => void; onRemove: (type: SupportDocumentType) => void }

export function SupportDocumentTypeDialog({ type, open, onOpenChange, onRemove }: SupportDocumentTypeDialogProps) {
  const title = type === null ? "Agregar documento" : "Editar documento"
  return (
    <FormModal open={open} onOpenChange={onOpenChange} triggerLabel={title} title={title} description="PDF de referencia para los docentes y el asistente" showTrigger={false}>
      {({ close }) => <TypeForm key={type?.id ?? "nuevo"} type={type} close={close} onRemove={onRemove} />}
    </FormModal>
  )
}
