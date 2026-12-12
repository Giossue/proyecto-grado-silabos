"use client"

import { GraduationCap, Power, PowerOff, Save } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { setAcademicRecordStatus, updateAcademicRecord } from "@/api/academic"
import { ApiError } from "@/api/client"
import { AdminCareerBackLink, AdminCareerTabs, type AdminCareerScreen } from "@/components/domain/academic/AdminCareerNavigation"
import { EmptyState } from "@/components/domain/EmptyState"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { SettingsSection } from "@/components/domain/SettingsAccordionSection"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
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

  return (
    <PageFrame title={`Datos de ${career.name}`} size="wide" eyebrow={<AdminCareerBackLink />}>
      <AdminCareerTabs careerCode={career.code} current="data" />
      <Card className="w-full max-w-2xl gap-12 px-(--card-spacing)">
        <SettingsSection id="career-data-title" data-tour="career-data" icon={GraduationCap} title="Datos de la carrera" description="Facultad, nombre y código">
          <form className="flex flex-col gap-6" onSubmit={submit} noValidate>
            <Field data-invalid={Boolean(errors.faculty_id)}>
              <FieldLabel htmlFor="career-faculty" required>
                Facultad asociada
              </FieldLabel>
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
            <Field data-invalid={Boolean(errors.nombre)}>
              <FieldLabel htmlFor="career-name" required>
                Nombre de carrera
              </FieldLabel>
              <Input id="career-name" value={values.nombre} onChange={(event) => setField("nombre", event.target.value)} aria-required="true" />
              <FieldError errors={errors.nombre} />
            </Field>
            <Field data-invalid={Boolean(errors.code)}>
              <FieldLabel htmlFor="career-code" required>
                Código de carrera
              </FieldLabel>
              <Input id="career-code" value={values.code} onChange={(event) => setField("code", event.target.value)} aria-required="true" aria-describedby="career-code-help" />
              <FieldDescription id="career-code-help">Va en la dirección de las páginas de la carrera</FieldDescription>
              <FieldError errors={errors.code} />
            </Field>
            {generalError ? (
              <Alert variant="destructive">
                <AlertDescription>{generalError}</AlertDescription>
              </Alert>
            ) : null}
            <div>
              <Button type="submit" disabled={saving || unchanged}>
                {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
                Guardar cambios
              </Button>
            </div>
          </form>
        </SettingsSection>
        <Separator className="-my-6" />
        <SettingsSection id="career-status-title" data-tour="career-status" icon={career.active ? Power : PowerOff} title="Estado" description={career.active ? "La carrera participa en los procesos de sílabos" : "La carrera no participa en los procesos de sílabos"}>
          <div>
            <StatusBadge label={career.active ? "Activa" : "Inactiva"} tone={career.active ? "success" : "neutral"} />
          </div>
          {career.active && career.deactivate_block ? <p className="text-muted-foreground">{career.deactivate_block}</p> : null}
          <div>
            <Button
              type="button"
              variant={career.active ? "outline" : "default"}
              className={career.active ? "text-destructive-text" : undefined}
              disabled={career.active && Boolean(career.deactivate_block)}
              onClick={() => {
                setStatusError(null)
                setStatusOpen(true)
              }}
            >
              {career.active ? <PowerOff data-icon="inline-start" aria-hidden="true" /> : <Power data-icon="inline-start" aria-hidden="true" />}
              {career.active ? "Desactivar carrera" : "Reactivar carrera"}
            </Button>
          </div>
        </SettingsSection>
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

export function CareerDataPending({ careerCode, error, onRetry }: { careerCode: string; error: string | null; onRetry: () => void }) {
  return (
    <PageFrame title="Datos de la carrera" size="wide" loading={!error} eyebrow={<AdminCareerBackLink />}>
      <AdminCareerTabs careerCode={careerCode} current="data" />
      {error ? (
        <LoadErrorState message={error} onRetry={onRetry} />
      ) : (
        <Card className="w-full max-w-2xl gap-6 px-(--card-spacing)" data-skeleton="career-data">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-(--control-height) w-full" />
            </div>
          ))}
          <Skeleton className="h-(--control-height) w-40" />
        </Card>
      )}
    </PageFrame>
  )
}

export function InactiveCareerNotice({ career, work }: { career: AdminCareerRecord; work: Exclude<AdminCareerScreen, "data"> }) {
  return (
    <PageFrame title={`${WORK_TITLES[work]} de ${career.name}`} size="wide" eyebrow={<AdminCareerBackLink />}>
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
