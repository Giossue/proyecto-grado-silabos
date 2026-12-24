"use client"

import { ListX, Save } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import type { FormEvent } from "react"
import { createSupportDocumentType, updateSupportDocumentType, type SupportDocumentType } from "@/api/support-documents"
import { DialogActions } from "@/components/domain/DialogActions"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { Field, FieldError, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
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
  const form = useSchemaForm(supportDocumentTypeSchema(), {
    defaultValues: { name: type?.name ?? "", hint: type?.hint ?? "", required: type?.required ?? true, institutional: type?.institutional ?? false },
  })
  const { name, hint, required, institutional } = form.watch()
  const errors = form.formState.errors
  const nameError = fieldMessage(errors, "name")
  const hintError = fieldMessage(errors, "hint")
  const ownerError = fieldMessage(errors, "institutional")
  const failure = serverMessage(errors)

  const save = form.handleSubmit(async (values) => {
    const input = { name: values.name ?? "", hint: values.hint ?? "", required: values.required === true, institutional: values.institutional === true }
    try {
      const { message } = await (type === null ? createSupportDocumentType(input) : updateSupportDocumentType(type.id, input))
      await queryClient.invalidateQueries({ queryKey: supportDocumentKeys.all })
      void queryClient.invalidateQueries({ queryKey: notificationKeys.pending() })
      close()
      toast.success(withoutFinalPeriod(message))
    } catch (reason) {
      applyApiErrors(form.setError, reason, { fallback: "No se pudo guardar el documento" })
    }
  })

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
        <Field orientation="horizontal" className="items-center">
          <Switch id="support-type-required" checked={required === true} onCheckedChange={(value) => form.setValue("required", value)} />
          <FieldLabel htmlFor="support-type-required">Obligatorio</FieldLabel>
        </Field>
        <FormDialogActions
          label="Guardar"
          icon={Save}
          close={close}
          processing={form.formState.isSubmitting}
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
