"use client"

import { ArrowLeft, ArrowRight, CalendarPlus } from "lucide-react"
import { useState, type FormEvent } from "react"
import { createAcademicRecord } from "@/api/academic"
import { createProcess } from "@/api/processes"
import { DatePicker } from "@/components/DatePicker"
import { useInvalidFocus } from "@/components/domain/academic/useInvalidFocus"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogFooter } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel, FieldSet } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { useFormSteps } from "@/composables/useFormSteps"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { useInstitutionToday } from "@/composables/useInstitutionDate"
import { applyApiErrors, errorMessages, generalMessage, useSchemaForm } from "@/lib/forms"
import { periodSchema } from "@silabos/shared/schemas/academic"
import { processCreationSchema } from "@silabos/shared/schemas/syllabus"

type ConvocationPeriodDialogProps = {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onSaved?: (message: string) => void
}

type Form = { starts_on: string; ends_on: string; starts_at: string; due_at: string }

const EMPTY_FORM: Form = { starts_on: "", ends_on: "", starts_at: "", due_at: "" }
const PERIOD_FIELDS = ["starts_on", "ends_on"] as const
const schema = periodSchema({ startsOn: null, creating: true })
  .pick({ starts_on: true, ends_on: true })
  .extend(processCreationSchema().pick({ starts_at: true, due_at: true }).shape)

export function ConvocationPeriodDialog({ open, onOpenChange, onSaved }: ConvocationPeriodDialogProps) {
  const [isOpen, setOpen] = useModelOpen(open, onOpenChange)
  const [processing, setProcessing] = useState(false)
  const schemaForm = useSchemaForm(schema, { defaultValues: EMPTY_FORM })
  const watched = schemaForm.watch()
  const form: Form = { starts_on: String(watched.starts_on ?? ""), ends_on: String(watched.ends_on ?? ""), starts_at: String(watched.starts_at ?? ""), due_at: String(watched.due_at ?? "") }
  const formErrors = schemaForm.formState.errors
  const failure = generalMessage(formErrors, Object.keys(EMPTY_FORM))
  const errors: Partial<Record<keyof Form, string[]>> = {
    starts_on: errorMessages(formErrors.starts_on),
    ends_on: errorMessages(formErrors.ends_on),
    starts_at: errorMessages(formErrors.starts_at),
    due_at: errorMessages(formErrors.due_at),
  }
  const [createdPeriodId, setCreatedPeriodId] = useState<string | null>(null)
  const { step, goTo, reset: resetStep, stepClassName } = useFormSteps<1 | 2>(1)
  useOpened(isOpen, () => {
    schemaForm.reset(EMPTY_FORM)
    setCreatedPeriodId(null)
    resetStep()
  })

  const todayIso = useInstitutionToday()
  // A period that already ended cannot be opened, even when its classes started in the past.
  const periodEndMinimum = form.starts_on > todayIso ? form.starts_on : todayIso
  const startMinimum = form.starts_on > todayIso ? form.starts_on : todayIso
  const dueMinimum = form.starts_at > startMinimum ? form.starts_at : startMinimum
  const periodEnd = form.ends_on || undefined
  const { form: formElement, focusInvalid } = useInvalidFocus()
  const periodCreated = createdPeriodId !== null

  const update = (key: keyof Form, value: string): void => {
    schemaForm.setValue(key, value)
    schemaForm.clearErrors(key)
    if (key === "starts_on" && value && form.ends_on && form.ends_on < value) schemaForm.setValue("ends_on", "")
    if (key !== "starts_on" && key !== "ends_on") return
    const first = key === "starts_on" ? value : form.starts_on
    const last = key === "ends_on" ? value : form.ends_on
    for (const date of ["starts_at", "due_at"] as const) {
      if (form[date] && (form[date] < first || (last && form[date] > last))) schemaForm.setValue(date, "")
    }
  }

  const submitOrReturn = schemaForm.handleSubmit(
    () => submit(),
    (invalid) => {
      if (PERIOD_FIELDS.some((key) => invalid[key])) goTo(1)
    },
  )

  const handleFormSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (step === 2) await submitOrReturn(event)
    else if (await schemaForm.trigger(PERIOD_FIELDS)) {
      goTo(2)
      return
    }
    focusInvalid()
  }

  const submit = async (): Promise<void> => {
    setProcessing(true)
    schemaForm.clearErrors()
    try {
      let periodId = createdPeriodId
      let message = "Periodo académico creado"
      if (!periodId) {
        const period = await createAcademicRecord("periodo", { starts_on: form.starts_on, ends_on: form.ends_on })
        periodId = period.id ?? null
        message = period.message
        setCreatedPeriodId(periodId)
      }
      if (periodId) {
        const process = await createProcess({ period_id: periodId, starts_at: form.starts_at, due_at: form.due_at })
        message = process.message
      }
      setOpen(false)
      onSaved?.(message)
    } catch (reason) {
      const next = applyApiErrors(schemaForm.setError, reason, { fallback: "No se pudo abrir el proceso de sílabos. Inténtelo de nuevo" })
      if (next.starts_on || next.ends_on) goTo(1)
    } finally {
      setProcessing(false)
    }
  }

  const heading = step === 1 ? { title: "Periodo académico", description: "Defina el inicio y el fin de clases" } : { title: "Elaboración de sílabos", description: "Defina el inicio de la elaboración y la fecha límite de entrega, dentro del periodo" }
  const description = periodCreated ? "El periodo se creó; falta abrir el proceso de sílabos" : heading.description

  return (
    <FormModal open={isOpen} onOpenChange={setOpen} triggerLabel="Nuevo periodo académico" title={heading.title} description={description}>
      {({ close }) => (
        <form ref={formElement} onSubmit={(event) => void handleFormSubmit(event)} noValidate>
          <FieldGroup>
            {failure ? <FeedbackAlert message={failure} /> : null}
            <div className="relative overflow-hidden">
              {step === 1 ? (
                <FieldSet key="period" className={stepClassName}>
                  <div className="grid grid-cols-2 items-start gap-4">
                    <Field data-invalid={Boolean(errors.starts_on)}>
                      <FieldLabel htmlFor="convocation-period-starts" required>
                        Inicio de clases
                      </FieldLabel>
                      <DatePicker id="convocation-period-starts" value={form.starts_on} onValueChange={(value) => update("starts_on", value)} disabled={periodCreated} required ariaInvalid={Boolean(errors.starts_on)} />
                      <FieldError errors={errors.starts_on} />
                    </Field>
                    <Field data-invalid={Boolean(errors.ends_on?.length)}>
                      <FieldLabel htmlFor="convocation-period-ends" required>
                        Fin de clases
                      </FieldLabel>
                      <DatePicker id="convocation-period-ends" value={form.ends_on} onValueChange={(value) => update("ends_on", value)} minValue={periodEndMinimum} disabled={periodCreated} required ariaInvalid={Boolean(errors.ends_on?.length)} />
                      <FieldError errors={errors.ends_on} />
                    </Field>
                  </div>
                </FieldSet>
              ) : (
                <FieldSet key="syllabus" className={stepClassName}>
                  <div className="grid grid-cols-2 items-start gap-4">
                    <Field data-invalid={Boolean(errors.starts_at)}>
                      <FieldLabel htmlFor="convocation-starts" required>
                        Inicio de la elaboración
                      </FieldLabel>
                      <DatePicker id="convocation-starts" value={form.starts_at} onValueChange={(value) => update("starts_at", value)} minValue={startMinimum} maxValue={periodEnd} required ariaInvalid={Boolean(errors.starts_at)} />
                      <FieldError errors={errors.starts_at} />
                    </Field>
                    <Field data-invalid={Boolean(errors.due_at)}>
                      <FieldLabel htmlFor="convocation-due" required>
                        Fecha límite de entrega
                      </FieldLabel>
                      <DatePicker id="convocation-due" value={form.due_at} onValueChange={(value) => update("due_at", value)} minValue={dueMinimum} maxValue={periodEnd} required ariaInvalid={Boolean(errors.due_at)} />
                      <FieldError errors={errors.due_at} />
                    </Field>
                  </div>
                </FieldSet>
              )}
            </div>
            <FormDialogFooter>
              {step === 1 ? (
                <Button type="button" variant="outline" onClick={close}>
                  Cancelar
                </Button>
              ) : (
                <Button type="button" variant="outline" onClick={() => goTo(1)}>
                  <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                  Atrás
                </Button>
              )}
              {step === 1 ? (
                <Button type="submit">
                  Siguiente
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              ) : (
                <Button type="submit" disabled={processing}>
                  {processing ? <Spinner data-icon="inline-start" /> : <CalendarPlus data-icon="inline-start" aria-hidden="true" />}
                  Abrir proceso de sílabos
                </Button>
              )}
            </FormDialogFooter>
          </FieldGroup>
        </form>
      )}
    </FormModal>
  )
}
