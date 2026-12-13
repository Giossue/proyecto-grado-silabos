"use client"

import { CalendarClock, RefreshCcw } from "lucide-react"
import { useState } from "react"
import { ApiError } from "@/api/client"
import { extendProcessDeadline, type DeadlineExtensionPayload, type SyllabusProcess } from "@/api/processes"
import { DatePicker } from "@/components/DatePicker"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { ProcessChangesDialog, type ProcessChanges } from "@/components/domain/syllabus/ProcessChangesDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import type { TemplateDraftImpact } from "@/api/template"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { impactLines, pendingLines, type PendingCounts } from "@/lib/processImpact"
import { applyApiErrors, errorMessages, useSchemaForm } from "@/lib/forms"
import { deadlineExtensionSchema } from "@silabos/shared/schemas/syllabus"

type DeadlineExtensionDialogProps = {
  process: SyllabusProcess
  display?: "button" | "menu"
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onSaved?: (message: string) => void
}

type Confirmation = ProcessChanges & { flags: Partial<DeadlineExtensionPayload> }

const confirmationFor = (reason: unknown): Confirmation | null => {
  if (!(reason instanceof ApiError)) return null
  const { payload } = reason
  const pending = (payload.pending_counts ?? payload.counts) as PendingCounts | undefined
  if (payload.code === "plantilla_cambiada") {
    const impact = payload.impact as TemplateDraftImpact | undefined
    return { message: reason.message, lines: [...(impact ? impactLines(impact) : []), ...(payload.pending_counts ? pendingLines(pending!) : [])], flags: { confirmar_rehacer: true, ...(payload.pending_counts ? { confirmar_cambios: true } : {}) } }
  }
  if (payload.code === "cambios_pendientes") return { message: reason.message, lines: pending ? pendingLines(pending) : [], flags: { confirmar_cambios: true } }
  return null
}

export function DeadlineExtensionDialog({ process, display = "button", open, onOpenChange, onSaved }: DeadlineExtensionDialogProps) {
  const [isOpen, setOpen] = useModelOpen(open, onOpenChange)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const form = useSchemaForm(deadlineExtensionSchema, { defaultValues: { due_at: "" } })
  const processing = form.formState.isSubmitting
  const errors = form.formState.errors as Record<string, unknown>
  const dueAt = String(form.watch("due_at") ?? "")
  const dueErrors = [...(errorMessages(errors.due_at) ?? []), ...(errorMessages(errors.process) ?? [])]
  useOpened(isOpen, () => form.reset({ due_at: "" }))

  const finalized = process.state === "cerrado"
  const submitLabel = finalized ? "Prorrogar y reabrir" : "Prorrogar entrega"
  const ordinal = `Prórroga ${Math.min(process.extensions_used + 1, process.extensions_max)} de ${process.extensions_max}`
  const limit = formatDateDisplay(process.extension_limit_on, { dateStyle: "medium" })

  const extend = async (flags: Partial<DeadlineExtensionPayload> = {}): Promise<void> => {
    try {
      const result = await extendProcessDeadline(process.id, { due_at: dueAt, ...flags })
      setConfirmation(null)
      setOpen(false)
      onSaved?.(result.message)
    } catch (reason) {
      const asked = confirmationFor(reason)
      setConfirmation(asked)
      if (!asked && reason instanceof ApiError) applyApiErrors(form.setError, reason, { fallback: reason.message })
    }
  }

  const submit = (): Promise<void> => extend()

  return (
    <>
      <FormModal
        open={isOpen}
        onOpenChange={setOpen}
        triggerLabel="Prorrogar plazo"
        showTrigger={display !== "menu"}
        title="Prorrogar el plazo de entrega"
        description="Mueve la fecha límite de entrega hacia adelante para todos los procesos de sílabos"
        trigger={<Button variant="outline">Prorrogar plazo</Button>}
      >
        {({ close }) => (
          <form noValidate onSubmit={form.handleSubmit(submit)}>
            <FieldGroup>
              <p className="text-sm font-medium">{ordinal}</p>
              {finalized ? (
                <Alert>
                  <RefreshCcw aria-hidden="true" />
                  <AlertDescription>Al prorrogar, el proceso de sílabos se vuelve a abrir con la nueva fecha y sus sílabos reciben los cambios pendientes</AlertDescription>
                </Alert>
              ) : null}
              <Field data-invalid={errors.due_at !== undefined}>
                <FieldLabel htmlFor="extension-due" required>
                  Nueva fecha límite de entrega
                </FieldLabel>
                <DatePicker id="extension-due" value={dueAt} onValueChange={(value) => form.setValue("due_at", value)} required maxValue={process.extension_limit_on} ariaInvalid={errors.due_at !== undefined} />
                <FieldDescription>Debe ser posterior a la fecha límite vigente</FieldDescription>
                <FieldDescription>Hasta el último día de clases: {limit}</FieldDescription>
                <FieldError errors={dueErrors} />
              </Field>
              <FormDialogActions close={close} processing={processing} icon={CalendarClock} label={submitLabel} />
            </FieldGroup>
          </form>
        )}
      </FormModal>
      <ProcessChangesDialog changes={confirmation} confirmLabel="Prorrogar y aplicar" icon={CalendarClock} processing={processing} onConfirm={() => void form.handleSubmit(() => extend(confirmation?.flags))()} onCancel={() => setConfirmation(null)} />
    </>
  )
}
