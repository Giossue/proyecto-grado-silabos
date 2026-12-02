"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, PencilLine, TriangleAlert } from "lucide-react"
import { useState, type FormEvent } from "react"
import { academicCareerScope } from "@/api/careerScope"
import { ApiError } from "@/api/client"
import { fillBulkField, getBulkFields, type BulkField } from "@/api/ficha-bulk"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { TeacherChoiceEditor } from "@/components/domain/syllabus/TeacherChoiceEditor"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useOpened } from "@/composables/useModelOpen"
import { namesList, ownTextLossOf, type OwnTextLoss, isPurgeCancelled } from "@/lib/purgeNotice"
import { queryErrorMessage } from "@/lib/queryClient"
import { keepDocumentMarks, withoutDocumentMarks } from "@/lib/teacherEdits"
import { withoutFinalPeriod } from "@/lib/utils"
import { BULK_NO_OPTIONS } from "@silabos/shared/schemas/imports"
import { RESPONSE_NODE, TEACHER_LOCKED_EMPTY, TEACHER_OPTIONS_EMPTY, responseAttrs, responseNeedsOptions, teacherChoiceOf, teacherLockedEmpty, withinResponse, withTeacherChoice } from "@silabos/shared/lib/responseKinds"
import { nodesOfType, type DocumentNode } from "@silabos/shared/lib/templateDocument"

export type BulkSubject = { id: string; name: string; code: string }

type BulkFieldDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  subjects: BulkSubject[]
  onApplied: (message: string) => void
}

type Problems = { field?: string; value?: string; request?: string }

const CHOOSE_FIELD = "Elija qué campo va a llenar"
const GENERAL = "General"

const sectionOf = (field: BulkField): string => field.section?.trim() || GENERAL
const nameOf = (field: BulkField): string => field.label.trim() || sectionOf(field)
const startOf = (field: BulkField): DocumentNode => (field.template ?? field.content) as DocumentNode
const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many)
const subjectsText = (count: number): string => `${count} ${plural(count, "materia", "materias")}`

const problemOf = (value: DocumentNode): string | null => {
  if (nodesOfType(value, RESPONSE_NODE).some((node) => responseNeedsOptions(responseAttrs(node)))) return BULK_NO_OPTIONS

  if (teacherLockedEmpty(value)) return TEACHER_LOCKED_EMPTY
  return teacherChoiceOf(value).options?.options.every((option) => option.trim() === "") ? TEACHER_OPTIONS_EMPTY : null
}

const focus = (id: string): void => document.getElementById(id)?.focus()

export function BulkFieldDialog({ open, onOpenChange, subjects, onApplied }: BulkFieldDialogProps) {
  const [fieldId, setFieldId] = useState<string | null>(null)
  const [value, setValue] = useState<DocumentNode | null>(null)
  const [problems, setProblems] = useState<Problems>({})
  const [saving, setSaving] = useState(false)
  const [loss, setLoss] = useState<OwnTextLoss | null>(null)
  const query = useQuery({ queryKey: ["career-academics", "bulk-fields", academicCareerScope()], queryFn: getBulkFields, enabled: open, staleTime: 0, gcTime: 0 })

  useOpened(open, () => {
    setFieldId(null)
    setValue(null)
    setProblems({})
    setLoss(null)
  })

  const fields = query.data?.fields ?? []
  const lockReason = query.data?.lock_reason ?? null
  const loadError = queryErrorMessage(query, "No se pudieron cargar los campos")
  const field = fields.find((candidate) => candidate.id === fieldId) ?? null
  const sections = [...new Set(fields.map(sectionOf))]
  const missingIn = (candidate: BulkField): number => subjects.filter((subject) => !candidate.filled_subjects.includes(subject.id)).length

  const lostNames = (found: OwnTextLoss): string[] => subjects.filter((subject) => found.subjects.includes(subject.id)).map((subject) => subject.name)

  const chooseField = (id: string): void => {
    if (id === fieldId) return
    setFieldId(id)
    setValue(null)
    setProblems({})
    setLoss(null)
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (saving) return
    if (!field) {
      setProblems({ field: CHOOSE_FIELD })
      focus("bulk-field")
      return
    }
    const written = value ?? startOf(field)
    const problem = problemOf(written)
    if (problem) {
      setProblems({ value: withoutFinalPeriod(problem) })
      focus("bulk-value")
      return
    }
    setSaving(true)
    setProblems({})
    const payload = { field_id: field.id, value: written, subjects: subjects.map((subject) => subject.id) }
    try {
      const { applied } = await (loss ? fillBulkField(payload, true) : fillBulkField(payload))
      setLoss(null)
      onApplied(`Campo llenado en ${subjectsText(applied)}`)
      onOpenChange(false)
    } catch (reason) {
      if (isPurgeCancelled(reason)) return
      const lost = reason instanceof ApiError ? ownTextLossOf(reason.errors) : null
      setLoss(lost)
      if (lost) return
      if (!(reason instanceof ApiError)) setProblems({ request: "No se pudo llenar el campo" })
      else {
        const { value: onValue, ...others } = reason.errors
        setProblems({ value: onValue?.[0], request: onValue ? undefined : (Object.values(others).flat()[0] ?? reason.message) })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-(--overlay-max-height) flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (value !== null) event.preventDefault()
        }}
      >
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => void submit(event)} noValidate>
          <DialogHeader className="p-4">
            <DialogTitle>Llenar un campo</DialogTitle>
            <DialogDescription>
              Se escribe una sola vez para {subjects.length === 1 ? "la materia seleccionada" : `las ${subjects.length} materias seleccionadas`}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2">
            {loadError ? (
              <LoadErrorState message={loadError} onRetry={() => void query.refetch()} />
            ) : !query.data ? (
              <Skeleton className="h-(--control-height) w-full" />
            ) : lockReason ? (
              <FeedbackAlert message={lockReason} variant="default" />
            ) : (
              <FieldGroup>
                {problems.request ? <FeedbackAlert message={problems.request} /> : null}
                {loss ? (
                  <Alert variant="destructive" data-bulk-confirmation>
                    <TriangleAlert aria-hidden="true" />
                    <AlertTitle>Antes de llenar</AlertTitle>
                    <AlertDescription>
                      <p>{loss.message}</p>
                      {lostNames(loss).length > 0 ? <p>Pierden lo que tenían: {namesList(lostNames(loss))}</p> : null}
                      <p>Pulse «Reemplazar y llenar» para seguir o «Volver» para revisar</p>
                    </AlertDescription>
                  </Alert>
                ) : null}
                <Field data-invalid={Boolean(problems.field)}>
                  <FieldLabel htmlFor="bulk-field" required>
                    Campo
                  </FieldLabel>
                  <Select value={fieldId ?? ""} onValueChange={chooseField}>
                    <SelectTrigger id="bulk-field" className="w-full" aria-invalid={Boolean(problems.field)}>
                      <SelectValue placeholder="Elija qué campo llenar" />
                    </SelectTrigger>
                    <SelectContent className="max-w-(--radix-select-trigger-width)">
                      {sections.map((section) => {
                        const inSection = fields.filter((candidate) => sectionOf(candidate) === section)

                        return (
                          <SelectGroup key={section}>
                            {inSection.length > 1 || nameOf(inSection[0]!) !== section ? <SelectLabel>{section}</SelectLabel> : null}
                            {inSection.map((candidate) => (
                              <SelectItem key={candidate.id} value={candidate.id} className="whitespace-normal">
                                <span>
                                  {nameOf(candidate)}
                                  <span className="text-muted-foreground"> · {missingIn(candidate) ? `falta en ${missingIn(candidate)}` : "todas ya lo tienen"}</span>
                                </span>
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        )
                      })}
                    </SelectContent>
                  </Select>
                  {problems.field ? <FieldError errors={[problems.field]} /> : null}
                </Field>
                {field ? (
                  <>
                    <Field data-invalid={Boolean(problems.value)}>
                      <FieldLabel htmlFor={`bulk-editor-${field.id}`}>Lo que irá en las materias</FieldLabel>
                      <div id="bulk-value" tabIndex={-1} aria-describedby={problems.value ? "bulk-value-error" : undefined}>
                        <FieldResponseEditor
                          key={field.id}
                          id={`bulk-editor-${field.id}`}
                          template={field.template}
                          label={nameOf(field)}
                          career
                          askFor="a Administración"
                          value={withoutDocumentMarks(value ?? startOf(field))}
                          onValueChange={(next) => {
                            setValue((current) => keepDocumentMarks(next, current, startOf(field)))
                            setProblems((previous) => ({ ...previous, value: undefined }))
                            setLoss(null)
                          }}
                        />
                      </div>
                      {withinResponse(startOf(field)) ? null : (
                        <TeacherChoiceEditor
                          id={`bulk-editor-${field.id}`}
                          value={teacherChoiceOf(value)}
                          onValueChange={(choice) => {
                            setValue((current) => withTeacherChoice(current ?? startOf(field), choice))
                            setProblems((previous) => ({ ...previous, value: undefined }))
                            setLoss(null)
                          }}
                        />
                      )}
                      {problems.value ? (
                        <div id="bulk-value-error">
                          <FieldError errors={[problems.value]} />
                        </div>
                      ) : null}
                    </Field>
                  </>
                ) : null}
              </FieldGroup>
            )}
          </div>
          <DialogFooter className="mx-0 mb-0">
            {loss ? (
              <Button type="button" variant="outline" disabled={saving} onClick={() => setLoss(null)}>
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                Volver
              </Button>
            ) : (
              <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
                {lockReason ? "Cerrar" : "Cancelar"}
              </Button>
            )}
            {query.data && !lockReason ? (
              <Button type="submit" variant={loss ? "destructive" : "default"} disabled={saving}>
                {saving ? <Spinner data-icon="inline-start" /> : <PencilLine data-icon="inline-start" aria-hidden="true" />}
                {loss ? "Reemplazar y llenar" : field ? `Llenar ${subjectsText(subjects.length)}` : "Llenar materias"}
              </Button>
            ) : null}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
