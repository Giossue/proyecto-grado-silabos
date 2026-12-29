"use client"

import { parseDate } from "@internationalized/date"
import { CalendarClock, RefreshCcw } from "lucide-react"
import { useState } from "react"
import { ApiError } from "@/api/client"
import { extendProcessDeadline, type DeadlineExtensionPayload, type SyllabusProcess } from "@/api/processes"
import { DatePicker } from "@/components/DatePicker"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { ProcessChangesDialog, type ProcessChanges } from "@/components/domain/syllabus/ProcessChangesDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { useInstitutionToday } from "@/composables/useInstitutionDate"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import type { TemplateDraftImpact } from "@/api/template"
import { impactLines, pendingLines, type PendingCounts } from "@/lib/processImpact"
import { applyApiErrors, errorMessages, generalMessage, useSchemaForm } from "@/lib/forms"
import { deadlineExtensionSchema } from "@silabos/shared/schemas/syllabus"

type DeadlineExtensionDialogProps = {
  process: SyllabusProcess
  display?: "button" | "menu"
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onSaved?: (message: string) => void
}

const dayAfter = (value: string): string => parseDate(value.slice(0, 10)).add({ days: 1 }).toString()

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
  const failure = generalMessage(form.formState.errors, ["due_at", "process"])
  const dueAt = String(form.watch("due_at") ?? "")
  const dueErrors = [...(errorMessages(errors.due_at) ?? []), ...(errorMessages(errors.process) ?? [])]
  useOpened(isOpen, () => form.reset({ due_at: "" }))

  const today = useInstitutionToday()
  const afterCurrent = dayAfter(process.due_at)
  const firstDay = afterCurrent > today ? afterCurrent : today
  const finalized = process.state === "cerrado"
  const submitLabel = finalized ? "Reabrir" : "Prorrogar entrega"

  const extend = async (flags: Partial<DeadlineExtensionPayload> = {}): Promise<void> => {
    try {
      const result = await extendProcessDeadline(process.id, { due_at: dueAt, ...flags })
      setConfirmation(null)
      setOpen(false)
      onSaved?.(result.message)
    } catch (reason) {
      const asked = confirmationFor(reason)
      setConfirmation(asked)
      if (!asked) applyApiErrors(form.setError, reason, { fallback: `No se pudo ${finalized ? "reabrir el proceso de sílabos" : "prorrogar el plazo de entrega"}. Inténtelo de nuevo` })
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
        title={finalized ? "Reabrir el proceso de sílabos" : "Prorrogar el plazo de entrega"}
        description={finalized ? "Fije la nueva fecha límite de entrega" : "Amplía la fecha límite de entrega en todas las carreras"}
        trigger={<Button variant="outline">Prorrogar plazo</Button>}
      >
        {({ close }) => (
          <form noValidate onSubmit={form.handleSubmit(submit)}>
            <FieldGroup>
              {failure ? <FeedbackAlert message={failure} /> : null}
              {finalized ? (
                <Alert>
                  <RefreshCcw aria-hidden="true" />
                  <AlertDescription>El proceso se reabre con la nueva fecha y los cambios pendientes se aplican a sus sílabos</AlertDescription>
                </Alert>
              ) : null}
              <Field data-invalid={errors.due_at !== undefined}>
                <FieldLabel htmlFor="extension-due" required>
                  Nueva fecha límite de entrega
                </FieldLabel>
                <DatePicker id="extension-due" value={dueAt} onValueChange={(value) => form.setValue("due_at", value)} required minValue={firstDay} maxValue={process.extension_limit_on} ariaInvalid={errors.due_at !== undefined} />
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
