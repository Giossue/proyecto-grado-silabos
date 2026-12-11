"use client"

import { Check, Pencil, RefreshCw } from "lucide-react"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { updateAcademicRecord } from "@/api/academic"
import { ApiError } from "@/api/client"
import { DatePicker } from "@/components/DatePicker"
import { FacultyLogoField } from "@/components/domain/academic/FacultyLogoField"
import { FacultyLogoPreview } from "@/components/domain/academic/FacultyLogoPreview"
import { DialogActions, type DialogAction } from "@/components/domain/DialogActions"
import { FormDialogActions, FormDialogFooter } from "@/components/domain/FormDialogActions"
import { FormModal } from "@/components/domain/FormModal"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useModelOpen, useOpened } from "@/composables/useModelOpen"
import { applyApiErrors, errorMap, useSchemaForm } from "@/lib/forms"
import { askPurge, purgeMessageOf } from "@/lib/purgeNotice"
import { prepareLogoFile } from "@/lib/logoPrepare"
import { careerSchema, facultySchema, periodSchema } from "@silabos/shared/schemas/academic"
import type { CatalogRecord, GovernanceCatalogEntity } from "@/types/academic"

type Option = { value: string; label: string }
type EditForm = { nombre: string; code: string; faculty_id: string; starts_on: string; ends_on: string }

type CatalogEditDialogProps = {
  entity: GovernanceCatalogEntity
  recordId: string
  recordName: string
  recordCode?: string | null
  facultyId?: string | null
  startsOn?: string | null
  endsOn?: string | null
  faculties: CatalogRecord[]
  lockReason?: string | null
  logoUrl?: string | null
  showTrigger?: boolean
  actions?: DialogAction[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onSaved?: (message: string) => void
  onAction?: (key: string) => void
}

const NO_ACTIONS: DialogAction[] = []
const FIELD_ERRORS = ["nombre", "code", "faculty_id", "starts_on", "ends_on", "logo"]
const ENTITY_LABELS: Record<GovernanceCatalogEntity, string> = { facultad: "facultad", carrera: "carrera", periodo: "periodo académico" }
const editSchema = (entity: GovernanceCatalogEntity, values: EditForm) =>
  entity === "facultad" ? facultySchema({ updating: true }) : entity === "carrera" ? careerSchema({ updating: true }) : periodSchema({ startsOn: values.starts_on, creating: false })

const LOGO_HINT = "PNG, JPG o WebP. Se ajusta a 600 × 180 px con fondo transparente"

export function CatalogEditDialog({
  entity,
  recordId,
  recordName,
  recordCode,
  facultyId,
  startsOn,
  endsOn,
  faculties,
  lockReason,
  logoUrl,
  showTrigger = true,
  actions = NO_ACTIONS,
  open,
  onOpenChange,
  onSaved,
  onAction,
}: CatalogEditDialogProps) {
  const initialForm = (): EditForm => ({
    nombre: recordName,
    code: recordCode ?? "",
    faculty_id: facultyId ?? "",
    starts_on: startsOn ?? "",
    ends_on: endsOn ?? "",
  })
  const [isOpen, setOpen] = useModelOpen(open, onOpenChange)
  const [processing, setProcessing] = useState(false)
  const editForm = useSchemaForm((values) => editSchema(entity, values as EditForm), { defaultValues: initialForm() })
  const errors = errorMap(editForm.formState.errors)
  const [logo, setLogo] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const logoInput = useRef<HTMLInputElement | null>(null)
  const [viewing, setViewing] = useState(true)
  const watched = editForm.watch()
  const form: EditForm = { ...initialForm(), ...(watched as Partial<EditForm>) }

  const locked = Boolean(lockReason)
  const readOnly = locked || viewing
  const currentLogo = Boolean(logoUrl)
  const entityLabel = ENTITY_LABELS[entity]
  const capitalizedLabel = entityLabel.charAt(0).toUpperCase() + entityLabel.slice(1)
  const facultyOptions = faculties.filter((faculty) => faculty.activo || faculty.id === facultyId)

  const reset = (): void => {
    setViewing(true)
    editForm.reset(initialForm())
    setLogo(null)
    setLogoPreview(null)
  }
  useOpened(isOpen, reset, true)
  useEffect(() => () => {
    if (logoPreview) URL.revokeObjectURL(logoPreview)
  }, [logoPreview])
  const generalKey = Object.keys(errors).find((name) => !FIELD_ERRORS.some((field) => name === field || name.startsWith(`${field}.`)) && !name.startsWith("purge_"))
  const generalError = generalKey === undefined ? null : (errors[generalKey]?.[0] ?? null)

  const initial = initialForm()
  const unchanged =
    (Object.keys(initial) as (keyof EditForm)[]).every((key) => form[key] === initial[key]) &&
    logo === null

  const setField = (key: keyof EditForm, value: string): void => {
    editForm.setValue(key, value)
    editForm.clearErrors(key)
  }

  const logoValidationError = (message: string | null): void => {
    if (message) editForm.setError("logo" as keyof EditForm, { type: "client", message })
    else editForm.clearErrors("logo" as keyof EditForm)
  }

  // «Reemplazar» only picks the new image; it is fitted automatically and shown in place of the current one.
  const replaceLogo = async (file: File | undefined): Promise<void> => {
    if (!file) return
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return logoValidationError("Seleccione una imagen PNG, JPG o WebP")
    if (file.size > 10 * 1024 * 1024) return logoValidationError("La imagen no puede superar los 10 MB")
    try {
      const prepared = await prepareLogoFile(file)
      logoValidationError(null)
      setLogo(prepared)
      setLogoPreview(URL.createObjectURL(prepared))
    } catch (reason) {
      logoValidationError(reason instanceof Error ? reason.message : "No se pudo leer la imagen")
    }
  }

  const save = async (confirmPurge: boolean): Promise<void> => {
    setProcessing(true)
    const payload = new FormData()
    for (const [key, value] of Object.entries(editForm.getValues())) {
      if (key === "code" && entity !== "carrera") continue
      payload.set(key, String(value ?? ""))
    }
    if (logo) payload.set("logo", logo)
    if (confirmPurge) payload.set("confirm_purge", "1")
    try {
      const result = await updateAcademicRecord(entity, recordId, payload)
      setOpen(false)
      onSaved?.(result.message)
    } catch (reason) {
      const purgeMessage = reason instanceof ApiError && !confirmPurge ? purgeMessageOf(reason.errors) : undefined
      if (purgeMessage) {
        if (await askPurge(purgeMessage)) await save(true)
        return
      }
      applyApiErrors(editForm.setError, reason, { fallback: "No se pudo guardar" })
    } finally {
      setProcessing(false)
    }
  }

  const submit = async (): Promise<void> => {
    if (readOnly) return
    editForm.clearErrors()
    await editForm.handleSubmit(() => save(false))()
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void submit()
  }

  const selectField = (key: keyof EditForm, id: string, label: string, placeholder: string, options: Option[]) => (
    <Field data-invalid={Boolean(errors[key])}>
      <FieldLabel htmlFor={id} required>
        {label}
      </FieldLabel>
      <Select value={form[key]} onValueChange={(value) => setField(key, value)} required disabled={readOnly}>
        <SelectTrigger id={id}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <FieldError errors={errors[key]} />
    </Field>
  )

  const nameField = (
    <Field data-invalid={Boolean(errors.nombre)}>
      <FieldLabel htmlFor={`edit-name-${recordId}`} required>
        {entity === "facultad" ? "Nombre de facultad" : "Nombre de carrera"}
      </FieldLabel>
      <Input id={`edit-name-${recordId}`} value={form.nombre} onChange={(event) => setField("nombre", event.target.value)} aria-required="true" disabled={readOnly} />
      <FieldError errors={errors.nombre} />
    </Field>
  )

  return (
    <FormModal
      open={isOpen}
      onOpenChange={setOpen}
      triggerLabel="Editar"
      title={viewing ? capitalizedLabel : `Editar ${entityLabel}`}
      description={viewing ? "Datos registrados" : "Cambie los datos y guarde"}
      showTrigger={showTrigger}
    >
      {({ close }) => (
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            {generalError ? (
              <Alert variant="destructive">
                <AlertDescription>{generalError}</AlertDescription>
              </Alert>
            ) : null}
            {entity === "facultad" ? (
              <>
                {nameField}
                <Field data-invalid={Boolean(errors.logo)}>
                  <FieldLabel htmlFor={currentLogo ? undefined : `edit-faculty-logo-${recordId}`}>
                    Logo de la facultad
                  </FieldLabel>
                  {currentLogo ? (
                    <>
                      <FacultyLogoPreview
                        url={logoPreview ?? logoUrl ?? ""}
                        name={recordName}
                        action={
                          !readOnly ? (
                            <Button type="button" variant="outline" size="sm" className="bg-card/90" disabled={processing} onClick={() => logoInput.current?.click()}>
                              <RefreshCw data-icon="inline-start" aria-hidden="true" />
                              Reemplazar
                            </Button>
                          ) : null
                        }
                      />
                      <input
                        ref={logoInput}
                        type="file"
                        disabled={processing || readOnly}
                        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                        className="sr-only"
                        tabIndex={-1}
                        aria-hidden="true"
                        onChange={(event) => {
                          void replaceLogo(event.target.files?.[0])
                          event.target.value = ""
                        }}
                      />
                    </>
                  ) : (
                    <FacultyLogoField
                      value={logo}
                      onValueChange={setLogo}
                      inputId={`edit-faculty-logo-${recordId}`}
                      disabled={processing || readOnly}
                      invalid={Boolean(errors.logo)}
                      onValidationError={logoValidationError}
                    />
                  )}
                  {!currentLogo ? <FieldDescription>{LOGO_HINT}</FieldDescription> : null}
                  <FieldError errors={errors.logo} />
                </Field>
              </>
            ) : null}
            {entity === "carrera" ? (
              <>
                {selectField(
                  "faculty_id",
                  `edit-faculty-${recordId}`,
                  "Facultad asociada",
                  "Seleccione una facultad",
                  facultyOptions.map((faculty) => ({ value: faculty.id, label: faculty.activo ? faculty.nombre : `${faculty.nombre} (inactiva)` })),
                )}
                {nameField}
                <Field data-invalid={Boolean(errors.code)}>
                  <FieldLabel htmlFor={`edit-code-${recordId}`} required>
                    Código de carrera
                  </FieldLabel>
                  <Input id={`edit-code-${recordId}`} value={form.code} onChange={(event) => setField("code", event.target.value)} aria-required="true" disabled={readOnly} />
                  <FieldError errors={errors.code} />
                </Field>
              </>
            ) : null}
            {entity === "periodo" ? (
              <div className="grid grid-cols-2 items-start gap-4">
                <Field data-invalid={Boolean(errors.starts_on)}>
                  <FieldLabel htmlFor={`edit-starts-on-${recordId}`} required>
                    Fecha de inicio
                  </FieldLabel>
                  <DatePicker id={`edit-starts-on-${recordId}`} value={form.starts_on} onValueChange={(value) => setField("starts_on", value)} required disabled={readOnly} />
                  <FieldError errors={errors.starts_on} />
                </Field>
                <Field data-invalid={Boolean(errors.ends_on)}>
                  <FieldLabel htmlFor={`edit-ends-on-${recordId}`} required>
                    Fecha de fin
                  </FieldLabel>
                  <DatePicker id={`edit-ends-on-${recordId}`} value={form.ends_on} onValueChange={(value) => setField("ends_on", value)} required disabled={readOnly} />
                  <FieldError errors={errors.ends_on} />
                </Field>
              </div>
            ) : null}
            {viewing ? (
              <FormDialogFooter>
                {locked ? <DialogActions actions={actions} onSelect={(key) => onAction?.(key)} /> : null}
                <Button type="button" variant="outline" onClick={close}>
                  Cerrar
                </Button>
                <Button type="button" disabled={locked} onClick={() => setViewing(false)}>
                  <Pencil data-icon="inline-start" aria-hidden="true" />
                  Editar
                </Button>
              </FormDialogFooter>
            ) : (
              <FormDialogActions
                close={reset}
                processing={processing}
                disabled={unchanged || locked}
                icon={Check}
                label="Guardar cambios"
                secondary={<DialogActions actions={actions} onSelect={(key) => onAction?.(key)} />}
              />
            )}
          </FieldGroup>
        </form>
      )}
    </FormModal>
  )
}
