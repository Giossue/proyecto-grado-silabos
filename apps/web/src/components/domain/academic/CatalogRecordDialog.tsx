"use client"

import { Plus } from "lucide-react"
import { useState, type FormEvent } from "react"
import { createAcademicRecord } from "@/api/academic"
import { DatePicker } from "@/components/DatePicker"
import { FacultyLogoField } from "@/components/domain/academic/FacultyLogoField"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { FormDialogActions } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useInstitutionToday } from "@/composables/useInstitutionDate"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { applyApiErrors, errorMap, generalMessage, useSchemaForm } from "@/lib/forms"
import { careerSchema, facultySchema, periodSchema } from "@silabos/shared/schemas/academic"
import type { AcademicStructureProps, GovernanceCatalogEntity } from "@/types/academic"

type RecordForm = { nombre: string; code: string; faculty_id: string; starts_on: string; ends_on: string }

type CatalogRecordDialogProps = Pick<AcademicStructureProps, "options"> & {
  entity: GovernanceCatalogEntity
  disabled?: boolean
  showTrigger?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onSaved?: (message: string) => void
  onCreated?: (record: { id: string; nombre: string }) => void
}

// Select item that opens the new faculty dialog instead of becoming the field value.
const NEW_FACULTY = "nueva-facultad"

const EMPTY_FORM: RecordForm = { nombre: "", code: "", faculty_id: "", starts_on: "", ends_on: "" }

const LABELS: Record<GovernanceCatalogEntity, { trigger: string; title: string; description: string; submit: string; failure: string }> = {
  facultad: { trigger: "Nueva facultad", title: "Nueva facultad", description: "Complete los datos de la facultad", submit: "Crear facultad", failure: "No se pudo crear la facultad. Inténtelo de nuevo" },
  carrera: { trigger: "Nueva carrera", title: "Nueva carrera", description: "Complete los datos de la carrera", submit: "Crear carrera", failure: "No se pudo crear la carrera. Inténtelo de nuevo" },
  periodo: { trigger: "Nuevo periodo académico", title: "Nuevo periodo académico", description: "Complete los datos del periodo académico", submit: "Crear periodo", failure: "No se pudo crear el periodo académico. Inténtelo de nuevo" },
}

const SHOWN_FIELDS: Record<GovernanceCatalogEntity, string[]> = {
  facultad: ["nombre", "logo"],
  carrera: ["faculty_id", "nombre", "code"],
  periodo: ["starts_on", "ends_on"],
}

const recordSchema = (entity: GovernanceCatalogEntity, values: RecordForm) =>
  entity === "facultad" ? facultySchema({ updating: false }) : entity === "carrera" ? careerSchema({ updating: false }) : periodSchema({ startsOn: values.starts_on, creating: true })

const filled = (...values: string[]): boolean => values.every((value) => String(value).trim() !== "")

export function CatalogRecordDialog({ options, entity, disabled = false, showTrigger = true, open, onOpenChange, onSaved, onCreated }: CatalogRecordDialogProps) {
  const [isOpen, setOpen] = useModelOpen(open, onOpenChange)
  const [processing, setProcessing] = useState(false)
  const recordForm = useSchemaForm((values) => recordSchema(entity, values as RecordForm), { defaultValues: EMPTY_FORM })
  const watched = recordForm.watch()
  const form: RecordForm = { ...EMPTY_FORM, ...(watched as Partial<RecordForm>) }
  const errors = errorMap(recordForm.formState.errors)
  const failure = generalMessage(recordForm.formState.errors, SHOWN_FIELDS[entity])
  const [logo, setLogo] = useState<File | null>(null)
  const [newFacultyOpen, setNewFacultyOpen] = useState(false)
  // Faculties registered from this form, offered until the refreshed options include them.
  const [createdFaculties, setCreatedFaculties] = useState<{ id: string; nombre: string }[]>([])
  const faculties = [...(options.faculties ?? []), ...createdFaculties.filter((created) => !options.faculties?.some((item) => item.id === created.id))]
  const minimumPeriodDate = useInstitutionToday()
  const minimumPeriodEndDate = form.starts_on || minimumPeriodDate
  const labels = LABELS[entity]

  useOpened(isOpen, () => {
    recordForm.reset(EMPTY_FORM)
    setLogo(null)
    setNewFacultyOpen(false)
    setCreatedFaculties([])
  })

  const missingRequired = !{
    facultad: filled(form.nombre),
    carrera: filled(form.faculty_id, form.nombre, form.code),
    periodo: filled(form.starts_on, form.ends_on),
  }[entity]

  const setField = (key: keyof RecordForm, value: string): void => {
    recordForm.setValue(key, value)
    recordForm.clearErrors(key)
    if (key === "starts_on" && value && form.ends_on && form.ends_on < value) {
      recordForm.setValue("ends_on", "")
      recordForm.clearErrors("ends_on")
    }
  }

  const logoValidationError = (message: string | null): void => {
    if (message) recordForm.setError("logo" as keyof RecordForm, { type: "client", message })
    else recordForm.clearErrors("logo" as keyof RecordForm)
  }

  const save = recordForm.handleSubmit(
    async () => {
      setProcessing(true)
      const payload = new FormData()
      for (const [key, value] of Object.entries(recordForm.getValues())) {
        if (key === "code" && entity !== "carrera") continue
        payload.set(key, String(value ?? ""))
      }
      if (logo) payload.set("logo", logo)
      try {
        const result = await createAcademicRecord(entity, payload)
        setOpen(false)
        onSaved?.(result.message)
        if (result.id) onCreated?.({ id: result.id, nombre: String(recordForm.getValues().nombre).trim() })
      } catch (reason) {
        applyApiErrors(recordForm.setError, reason, { fallback: labels.failure })
      } finally {
        setProcessing(false)
      }
    },
  )

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (disabled) return
    recordForm.clearErrors()
    if (entity === "facultad" && !logo) {
      recordForm.setError("logo" as keyof RecordForm, { type: "client", message: "Cargue el logo de la facultad" })
      return
    }
    await save(event)
  }

  const selectField = (key: keyof RecordForm, id: string, label: string, placeholder: string, items: { value: string; label: string }[], add?: { value: string; label: string; onSelect: () => void }) => (
    <Field data-invalid={Boolean(errors[key])}>
      <FieldLabel htmlFor={id} required>
        {label}
      </FieldLabel>
      <Select
        value={form[key]}
        onValueChange={(value) => {
          if (add && value === add.value) add.onSelect()
          // Radix reports "" when the value is set before its new option is registered.
          else if (value) setField(key, value)
        }}
        required
      >
        <SelectTrigger id={id}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
          {add ? (
            <>
              {items.length > 0 ? <SelectSeparator /> : null}
              <SelectGroup>
                <SelectItem value={add.value}>
                  <Plus aria-hidden="true" />
                  {add.label}
                </SelectItem>
              </SelectGroup>
            </>
          ) : null}
        </SelectContent>
      </Select>
      <FieldError errors={errors[key]} />
    </Field>
  )

  // The new faculty dialog opens over the career one: their name fields need different ids.
  const nameId = entity === "carrera" ? "catalog-career-name" : "catalog-name"
  const nameField = (
    <Field data-invalid={Boolean(errors.nombre)}>
      <FieldLabel htmlFor={nameId} required>
        {entity === "facultad" ? "Nombre de facultad" : "Nombre de carrera"}
      </FieldLabel>
      <Input id={nameId} value={form.nombre} onChange={(event) => setField("nombre", event.target.value)} aria-required="true" />
      <FieldError errors={errors.nombre} />
    </Field>
  )

  const modal = (
    <FormModal
      open={isOpen}
      onOpenChange={setOpen}
      disabled={disabled}
      showTrigger={showTrigger}
      triggerLabel={labels.trigger}
      title={labels.title}
      description={labels.description}
    >
      {({ close }) => (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <FieldGroup>
            {failure ? <FeedbackAlert message={failure} /> : null}
            {entity === "facultad" ? (
              <>
                {nameField}
                <Field data-invalid={Boolean(errors.logo)}>
                  <FieldLabel htmlFor="faculty-logo" required>
                    Logo de la facultad
                  </FieldLabel>
                  <FacultyLogoField
                    value={logo}
                    onValueChange={setLogo}
                    inputId="faculty-logo"
                    required
                    disabled={processing}
                    invalid={Boolean(errors.logo)}
                    onValidationError={logoValidationError}
                  />
                  <FieldError errors={errors.logo} />
                </Field>
              </>
            ) : null}
            {entity === "carrera" ? (
              <>
                {selectField(
                  "faculty_id",
                  "catalog-faculty",
                  "Facultad asociada",
                  "Seleccione una facultad",
                  faculties.map((item) => ({ value: item.id, label: item.nombre ?? "" })),
                  { value: NEW_FACULTY, label: "Registrar nueva facultad", onSelect: () => setNewFacultyOpen(true) },
                )}
                {nameField}
                <Field data-invalid={Boolean(errors.code)}>
                  <FieldLabel htmlFor="catalog-code" required>
                    Código de carrera
                  </FieldLabel>
                  <Input id="catalog-code" value={form.code} onChange={(event) => setField("code", event.target.value)} aria-required="true" />
                  <FieldError errors={errors.code} />
                </Field>
              </>
            ) : null}
            {entity === "periodo" ? (
              <div className="grid grid-cols-2 items-start gap-4">
                <Field data-invalid={Boolean(errors.starts_on)}>
                  <FieldLabel htmlFor="catalog-starts-on" required>
                    Fecha de inicio
                  </FieldLabel>
                  <DatePicker id="catalog-starts-on" value={form.starts_on} onValueChange={(value) => setField("starts_on", value)} ariaInvalid={Boolean(errors.starts_on)} required />
                  <FieldError errors={errors.starts_on} />
                </Field>
                <Field data-invalid={Boolean(errors.ends_on)}>
                  <FieldLabel htmlFor="catalog-ends-on" required>
                    Fecha de fin
                  </FieldLabel>
                  <DatePicker
                    id="catalog-ends-on"
                    value={form.ends_on}
                    onValueChange={(value) => setField("ends_on", value)}
                    minValue={minimumPeriodEndDate}
                    ariaInvalid={Boolean(errors.ends_on)}
                    required
                  />
                  <FieldError errors={errors.ends_on} />
                </Field>
              </div>
            ) : null}
            <FormDialogActions close={close} processing={processing} disabled={missingRequired} icon={Plus} label={labels.submit} />
          </FieldGroup>
        </form>
      )}
    </FormModal>
  )

  if (entity !== "carrera") return modal

  return (
    <>
      {modal}
      {/* Outside the career form, so that saving the faculty does not submit the career. */}
      <CatalogRecordDialog
        entity="facultad"
        options={options}
        showTrigger={false}
        open={newFacultyOpen}
        onOpenChange={setNewFacultyOpen}
        onSaved={onSaved}
        onCreated={(created) => {
          setCreatedFaculties((previous) => [...previous, created])
          setField("faculty_id", created.id)
        }}
      />
    </>
  )
}
