"use client"

import { Pencil, Power, PowerOff, Save, X } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent, type ReactNode } from "react"
import { setAcademicRecordStatus, updateAcademicRecord } from "@/api/academic"
import { ApiError } from "@/api/client"
import { AdminCareerBackLink, AdminCareerPicker, AdminCareerTabs, type AdminCareerScreen } from "@/components/domain/academic/AdminCareerNavigation"
import { EmptyState } from "@/components/domain/EmptyState"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { DialogActions, type DialogAction } from "@/components/domain/DialogActions"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { sameCode } from "@/composables/useCodeLookup"
import { applyApiErrors, errorMap, useSchemaForm } from "@/lib/forms"
import { askPurge, purgeMessageOf } from "@/lib/purgeNotice"
import { paths } from "@/lib/routes"
import { toast } from "@/lib/toast"
import type { AcademicStructureProps, CatalogRecord } from "@/types/academic"
import { careerSchema } from "@silabos/shared/schemas/academic"

const WORK_TITLES: Record<Exclude<AdminCareerScreen, "data">, string> = {
  curriculum: "Malla",
  schedule: "Materias y asignaciones",
  teachers: "Docentes",
  project: "Proyecto",
  documents: "Documentos de apoyo",
}

export type AdminCareerRecord = AcademicStructureProps["catalogs"]["careers"][number]

type CareerForm = { faculty_id: string; nombre: string; code: string }

const FIELDS = ["faculty_id", "nombre", "code"]

export function careerStatusDescription(career: Pick<AdminCareerRecord, "name" | "active" | "deactivate_users">): string {
  if (!career.active) return `«${career.name}» volverá a participar en los próximos procesos de sílabos`
  const { coordinators = 0, teachers = 0 } = career.deactivate_users ?? {}
  const people = [coordinators && `${coordinators} ${coordinators === 1 ? "coordinador" : "coordinadores"}`, teachers && `${teachers} ${teachers === 1 ? "docente" : "docentes"}`]
    .filter(Boolean)
    .join(" y ")
  const retire = people ? `. Se retirarán ${people} de esta carrera; quien tenga rol en otra carrera lo conserva` : ""

  return `«${career.name}» dejará de participar en nuevos procesos de sílabos${retire}. Su historial se conserva y podrá reactivarla después`
}

export function CareerDataPage({ career, faculties }: { career: AdminCareerRecord; faculties: CatalogRecord[] }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const initial: CareerForm = { faculty_id: career.faculty_id, nombre: career.name, code: career.code }
  const form = useSchemaForm(() => careerSchema({ updating: true }), { defaultValues: initial })
  const errors = errorMap(form.formState.errors)
  const values: CareerForm = { ...initial, ...(form.watch() as Partial<CareerForm>) }
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [changingStatus, setChangingStatus] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const unchanged = FIELDS.every((key) => values[key as keyof CareerForm] === initial[key as keyof CareerForm])
  const facultyOptions = faculties.filter((faculty) => faculty.activo || faculty.id === career.faculty_id).sort((left, right) => left.nombre.localeCompare(right.nombre, "es"))
  const generalKey = Object.keys(errors).find((name) => !FIELDS.includes(name) && !name.startsWith("purge_"))
  const generalError = generalKey === undefined ? null : (errors[generalKey]?.[0] ?? null)

  const setField = (key: keyof CareerForm, value: string): void => {
    form.setValue(key, value)
    form.clearErrors(key)
  }

  const refresh = async (): Promise<void> => {
    await queryClient.invalidateQueries()
  }

  const save = async (confirmPurge: boolean): Promise<void> => {
    setSaving(true)
    const payload = new FormData()
    for (const [key, value] of Object.entries(form.getValues())) payload.set(key, String(value ?? ""))
    if (confirmPurge) payload.set("confirm_purge", "1")
    try {
      const result = await updateAcademicRecord("carrera", career.id, payload)
      const code = String(form.getValues().code ?? "")
      await refresh()
      toast.success(result.message)
      if (!sameCode(code, career.code)) router.replace(paths.admin.careerData(code))
    } catch (reason) {
      const purgeMessage = reason instanceof ApiError && !confirmPurge ? purgeMessageOf(reason.errors) : undefined
      if (purgeMessage) {
        if (await askPurge(purgeMessage)) await save(true)
        return
      }
      applyApiErrors(form.setError, reason, { fallback: "No se pudo guardar" })
    } finally {
      setSaving(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void form.handleSubmit(() => save(false))()
  }

  const changeStatus = async (): Promise<void> => {
    setChangingStatus(true)
    setStatusError(null)
    try {
      const result = await setAcademicRecordStatus("carrera", career.id, !career.active)
      setStatusOpen(false)
      await refresh()
      toast.success(result.message)
    } catch (reason) {
      setStatusError(reason instanceof ApiError ? reason.message : "No se pudo cambiar el estado de la carrera")
    } finally {
      setChangingStatus(false)
    }
  }

  const facultyName = faculties.find((faculty) => faculty.id === career.faculty_id)?.nombre ?? "Facultad no disponible"
  const statusAction: DialogAction = career.active
    ? { key: "status", label: "Desactivar carrera", icon: PowerOff, destructive: true, disabled: Boolean(career.deactivate_block), disabledReason: career.deactivate_block ?? undefined }
    : { key: "status", label: "Reactivar carrera", icon: Power }

  const cancel = (): void => {
    form.reset(initial)
    setEditing(false)
  }

  return (
    <PageFrame
      title={`Datos de ${career.name}`}
      size="wide"
      eyebrow={<AdminCareerBackLink />}
      switcher={<AdminCareerPicker careerCode={career.code} current="data" />}
      actions={
        editing ? (
          <>
            <Button type="button" variant="outline" disabled={saving} onClick={cancel}>
              <X data-icon="inline-start" aria-hidden="true" />
              Cancelar
            </Button>
            <Button type="submit" form="career-data-form" disabled={saving || unchanged}>
              {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
              {saving ? "Guardando…" : "Guardar cambios"}
            </Button>
          </>
        ) : (
          <>
            <DialogActions
              actions={[statusAction]}
              onSelect={() => {
                setStatusError(null)
                setStatusOpen(true)
              }}
            />
            <Button type="button" onClick={() => setEditing(true)}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              Editar datos
            </Button>
          </>
        )
      }
    >
      <AdminCareerTabs careerCode={career.code} current="data" />
      <Card data-tour="career-data" className="gap-0 px-(--card-spacing) py-2">
        <form id="career-data-form" onSubmit={submit} noValidate>
          <dl className="divide-y">
            <DataRow label="Facultad asociada" htmlFor={editing ? "career-faculty" : undefined}>
              {editing ? (
                <Field data-invalid={Boolean(errors.faculty_id)}>
                  <Select value={values.faculty_id} onValueChange={(value) => setField("faculty_id", value)}>
                    <SelectTrigger id="career-faculty" aria-required="true" className="w-full">
                      <SelectValue placeholder="Seleccione una facultad" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {facultyOptions.map((faculty) => (
                          <SelectItem key={faculty.id} value={faculty.id}>
                            {faculty.activo ? faculty.nombre : `${faculty.nombre} (inactiva)`}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <FieldError errors={errors.faculty_id} />
                </Field>
              ) : (
                facultyName
              )}
            </DataRow>
            <DataRow label="Nombre de carrera" htmlFor={editing ? "career-name" : undefined}>
              {editing ? (
                <Field data-invalid={Boolean(errors.nombre)}>
                  <Input id="career-name" value={values.nombre} onChange={(event) => setField("nombre", event.target.value)} aria-required="true" />
                  <FieldError errors={errors.nombre} />
                </Field>
              ) : (
                career.name
              )}
            </DataRow>
            <DataRow label="Código de carrera" htmlFor={editing ? "career-code" : undefined}>
              {editing ? (
                <Field data-invalid={Boolean(errors.code)}>
                  <Input id="career-code" value={values.code} onChange={(event) => setField("code", event.target.value)} aria-required="true" />
                  <FieldError errors={errors.code} />
                </Field>
              ) : (
                career.code
              )}
            </DataRow>
            <DataRow label="Estado">
              <StatusBadge label={career.active ? "Activa" : "Inactiva"} tone={career.active ? "success" : "neutral"} />
            </DataRow>
          </dl>
          {generalError ? (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{generalError}</AlertDescription>
            </Alert>
          ) : null}
        </form>
      </Card>
      <Dialog open={statusOpen} onOpenChange={setStatusOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{career.active ? "Desactivar carrera" : "Reactivar carrera"}</DialogTitle>
            <DialogDescription>{careerStatusDescription(career)}</DialogDescription>
          </DialogHeader>
          {statusError ? <FeedbackAlert message={statusError} /> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="button" variant={career.active ? "destructive" : "default"} disabled={changingStatus} onClick={() => void changeStatus()}>
              {changingStatus ? <Spinner data-icon="inline-start" /> : career.active ? <PowerOff data-icon="inline-start" aria-hidden="true" /> : <Power data-icon="inline-start" aria-hidden="true" />}
              {career.active ? "Desactivar" : "Reactivar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageFrame>
  )
}

function DataRow({ label, htmlFor, children }: { label: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 py-4 sm:grid-cols-[minmax(10rem,14rem)_1fr] sm:items-start sm:gap-6">
      <dt className="sm:pt-[calc((var(--control-height)-1.5rem)/2)]">
        {htmlFor ? (
          <FieldLabel htmlFor={htmlFor} required>
            {label}
          </FieldLabel>
        ) : (
          <span className="text-muted-foreground">{label}</span>
        )}
      </dt>
      <dd className="min-w-0 sm:pt-[calc((var(--control-height)-1.5rem)/2)] has-[input,button]:pt-0">{children}</dd>
    </div>
  )
}


export function CareerDataPending({ careerCode, error, onRetry }: { careerCode: string; error: string | null; onRetry: () => void }) {
  return (
    <PageFrame title="Datos de la carrera" size="wide" loading={!error} actionsSkeleton={error ? [] : ["w-46", "w-33"]} eyebrow={<AdminCareerBackLink />} switcher={<AdminCareerPicker careerCode={careerCode} current="data" />}>
      <AdminCareerTabs careerCode={careerCode} current="data" />
      {error ? (
        <LoadErrorState message={error} onRetry={onRetry} />
      ) : (
        <Card className="gap-0 px-(--card-spacing) py-2" data-skeleton="career-data" aria-busy="true">
          <dl className="divide-y" aria-hidden="true">
            {["w-80", "w-28", "w-12", "w-18"].map((width) => (
              <DataRow key={width} label={<Skeleton className="my-1 h-4 w-36" />}>
                <Skeleton className={`my-1 h-4 max-w-full ${width}`} />
              </DataRow>
            ))}
          </dl>
        </Card>
      )}
    </PageFrame>
  )
}

export function InactiveCareerNotice({ career, work }: { career: AdminCareerRecord; work: Exclude<AdminCareerScreen, "data"> }) {
  return (
    <PageFrame title={`${WORK_TITLES[work]} de ${career.name}`} size="wide" eyebrow={<AdminCareerBackLink />} switcher={<AdminCareerPicker careerCode={career.code} current={work} />}>
      <AdminCareerTabs careerCode={career.code} current={work} />
      <EmptyState icon={PowerOff} title="La carrera está inactiva" description="Reactívela en «Datos» para trabajar en su malla, sus materias, sus docentes y su proyecto">
        <Button asChild>
          <Link href={paths.admin.careerData(career.code)}>
            <Power data-icon="inline-start" aria-hidden="true" />
            Ir a «Datos»
          </Link>
        </Button>
      </EmptyState>
    </PageFrame>
  )
}
