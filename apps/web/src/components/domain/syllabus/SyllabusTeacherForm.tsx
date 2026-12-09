"use client"

import { ArrowLeft, ArrowRight, Check, LoaderCircle, Lock, MessageSquareText } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import type { SyllabusDetail, SyllabusField } from "@/api/syllabi"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { CommentCard } from "@/components/domain/syllabus/CorrectionComments"
import { FieldView } from "@/components/domain/syllabus/FieldView"
import { freeTextPlain } from "@/components/domain/syllabus/freeTextRender"
import { LinkedListsProvider, type LinkedListField } from "@/components/domain/syllabus/LinkedListsContext"
import { OptionFieldProvider } from "@/components/domain/syllabus/OptionBankContext"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { focusCellControl } from "@/lib/cellFocus"
import { responseDocument } from "@/lib/fieldResponses"
import { syllabusConditions } from "@/lib/responseConditions"
import { DatePicker } from "@/components/DatePicker"
import { fieldTitle, isTeacherField, labelShown, teacherFormFields } from "@/lib/syllabusForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { scrollBehavior } from "@/lib/motion"
import type { TeacherComment } from "@/lib/reviewComments"

type Section = SyllabusDetail["sections"][number]

/** Fecha de entrega del punto 12: la elige el docente en la sección donde la plantilla la imprime. */
export type DeliveryDateInput = {
  sectionId: string
  value: string | null
  onChange: (date: string) => void
  status?: "saving" | "saved"
  errors?: string[]
}

export type SyllabusTeacherFormProps = {
  sections: Section[]
  disabled?: boolean
  errors?: (fieldId: string) => string[]
  onValueChange?: (field: SyllabusField, value: DocumentNode) => void
  saveStatus?: (fieldId: string) => "saving" | "saved" | undefined
  active?: string
  onActiveChange?: (id: string) => void
  finalAction?: ReactNode
  deliveryDate?: DeliveryDateInput
  /** Una sección a la vez: no se pasa a la siguiente hasta llenar los campos obligatorios de las anteriores. */
  sequential?: boolean
  comments?: TeacherComment[]
}

/** Sin texto escrito: el mismo control que cuenta «Faltan N campos por completar». */
export const isFieldEmpty = (field: SyllabusField): boolean => !field.value || freeTextPlain(field.value).trim() === ""

export const HOLD_MESSAGE = "Complete este campo para pasar a la siguiente sección."
const LOCKED_HINT = "Complete las secciones anteriores para abrir esta"

const NO_ERRORS = (): string[] => []

export const documentOf = (field: { template?: DocumentNode | null; value: DocumentNode | null }): DocumentNode | null | undefined =>
  field.template ? responseDocument(field.template, field.value) : field.value

export function SyllabusTeacherForm({
  sections,
  disabled = false,
  errors = NO_ERRORS,
  onValueChange,
  saveStatus,
  active,
  onActiveChange,
  finalAction,
  deliveryDate,
  sequential = false,
  comments = [],
}: SyllabusTeacherFormProps) {
  const [localActive, setLocalActive] = useState("")
  const [held, setHeld] = useState<string | null>(null)
  const activeSectionId = active ?? localActive

  const setActive = (id: string): void => {
    if (active === undefined) setLocalActive(id)
    onActiveChange?.(id)
  }

  const conditions = syllabusConditions(sections, documentOf)
  const linkedFields = useMemo(
    () => sections.flatMap((section) => section.fields.map((field): LinkedListField => ({ key: field.key, document: () => documentOf(field) }))),
    [sections],
  )
  const shownFields = (section: Section): SyllabusField[] => teacherFormFields(section.fields).filter((field) => !conditions.hidden.has(field.key))
  const deliverySectionId = deliveryDate?.sectionId
  const visibleSections = sections.filter((section) => shownFields(section).length > 0 || section.id === deliverySectionId)
  const currentId = visibleSections.find((section) => section.id === activeSectionId)?.id ?? visibleSections[0]?.id ?? ""
  const shownSections = visibleSections.filter((section) => section.id === currentId)
  const tabbed = visibleSections.length > 1
  const position = visibleSections.findIndex((section) => section.id === currentId)
  const previousSection = visibleSections[position - 1] ?? null
  const nextSection = visibleSections[position + 1] ?? null

  const emptyIn = (section: Section): SyllabusField[] =>
    shownFields(section).filter((field) => field.required && isTeacherField(field) && isFieldEmpty(field))
  const deliveryMissing = (section: Section): boolean => Boolean(deliveryDate && section.id === deliverySectionId && !deliveryDate.value)
  const incomplete = (section: Section): boolean => emptyIn(section).length > 0 || deliveryMissing(section)
  const firstIncomplete = sequential ? visibleSections.findIndex(incomplete) : -1
  const reachable = (index: number): boolean => firstIncomplete < 0 || index <= firstIncomplete
  const heldHere = (section: Section): boolean => held === section.id && incomplete(section)
  const errorsOf = (field: SyllabusField, section: Section): string[] => [
    ...errors(field.id),
    ...(heldHere(section) && field.required && isTeacherField(field) && isFieldEmpty(field) ? [HOLD_MESSAGE] : []),
  ]
  const deliveryErrors = (section: Section): string[] => [...(deliveryDate?.errors ?? []), ...(heldHere(section) && deliveryMissing(section) ? [HOLD_MESSAGE] : [])]

  const missingIn = (section: Section): number =>
    shownFields(section).filter((field) => errorsOf(field, section).length > 0).length +
    (deliveryDate && section.id === deliverySectionId && deliveryErrors(section).length > 0 ? 1 : 0)

  const commentsOn = (field: SyllabusField): TeacherComment[] => comments.filter((comment) => comment.field_key === field.key)
  const pendingIn = (section: Section): number => shownFields(section).reduce((count, field) => count + commentsOn(field).length, 0)

  const saveStatusNode = (status: "saving" | "saved" | undefined): ReactNode =>
    status ? (
      <span data-save-status="" role="status" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        {status === "saving" ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <Check className="size-3.5" aria-hidden="true" />}
        {status === "saving" ? "Guardando…" : "Guardado"}
      </span>
    ) : null

  const goToSection = (id: string): void => {
    flushSync(() => {
      setHeld(null)
      setActive(id)
    })
    document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: scrollBehavior(), block: "start" })
  }

  /** Avanza solo si la sección actual está completa; si no, marca lo que falta y lleva al primero. */
  const advance = (id: string): void => {
    const target = visibleSections.findIndex((section) => section.id === id)
    if (reachable(target)) {
      goToSection(id)
      return
    }
    const current = visibleSections[position]
    if (!current) return
    flushSync(() => setHeld(current.id))
    const first = emptyIn(current)[0]
    const spot = document.getElementById(first ? `field-${first.id}` : "field-fecha_entrega")
    spot?.scrollIntoView({ behavior: scrollBehavior(), block: "center" })
    spot?.querySelector<HTMLElement>("input, textarea, button, [contenteditable='true']")?.focus({ preventScroll: true })
  }

  return (
    <LinkedListsProvider fields={linkedFields}>
      {tabbed ? (
        <Tabs value={currentId} className="w-full shrink-0" onValueChange={(id) => (reachable(visibleSections.findIndex((section) => section.id === id)) ? setActive(id) : undefined)}>
          <TabsList className="h-auto w-full flex-wrap justify-start" aria-label="Secciones del sílabo">
            {visibleSections.map((section, index) => {
              const missing = missingIn(section)
              const pending = pendingIn(section)
              const locked = !reachable(index)
              return (
                <TabsTrigger
                  key={section.id}
                  value={section.id}
                  id={`section-tab-${section.id}`}
                  aria-controls={section.id === currentId ? `section-${section.id}` : undefined}
                  disabled={locked}
                  title={locked ? LOCKED_HINT : undefined}
                  data-locked={locked ? "" : undefined}
                  className="h-(--control-height-sm) max-w-64 flex-none px-3 aria-selected:font-semibold"
                >
                  {locked ? <Lock aria-hidden="true" /> : null}
                  <span className="truncate">{section.title}</span>
                  {locked ? <span className="sr-only"> (bloqueada: {LOCKED_HINT.toLowerCase()})</span> : null}
                  {missing > 0 ? (
                    <Badge variant="destructive" data-missing-count="">
                      {missing}
                      <span className="sr-only"> por completar</span>
                    </Badge>
                  ) : null}
                  {pending > 0 ? (
                    <Badge variant="warning" data-comment-count="">
                      <MessageSquareText aria-hidden="true" />
                      {pending}
                      <span className="sr-only"> {pending === 1 ? "comentario" : "comentarios"}</span>
                    </Badge>
                  ) : null}
                </TabsTrigger>
              )
            })}
          </TabsList>
        </Tabs>
      ) : null}
      {shownSections.map((section) => (
        <section
          key={section.id}
          id={`section-${section.id}`}
          role={tabbed ? "tabpanel" : undefined}
          aria-labelledby={tabbed ? `section-tab-${section.id}` : undefined}
          onMouseDown={(event) => focusCellControl(event.nativeEvent)}
          className="teacher-form flex scroll-mt-6 [&_[data-slot=field-label]]:uppercase flex-col gap-6 rounded-md bg-card px-6 py-6 text-card-foreground shadow-surface ring-1 ring-surface-ring"
        >
          <header className="flex flex-col gap-1">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold uppercase">
              {section.title}
              {/* A required field shown without its name takes its mark here. */}
              {shownFields(section).some((field) => isTeacherField(field) && field.required && !labelShown(field, section)) ? (
                <span className="text-destructive-text" aria-hidden="true" data-required-mark="">
                  *
                </span>
              ) : null}
            </h2>
            {section.description ? <p className="text-sm text-muted-foreground">{section.description}</p> : null}
          </header>
          <FieldGroup>
            <div className="flex flex-col divide-y">
              {shownFields(section).map((field) => {
                const fieldErrors = errorsOf(field, section)
                const statusNode = saveStatusNode(isTeacherField(field) ? saveStatus?.(field.id) : undefined)
                const titled = labelShown(field, section)
                const helpId = isTeacherField(field) && field.help?.trim() ? `help-${field.id}` : undefined
                return (
                  <div key={field.id} data-field-key={field.key} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                    {titled || helpId ? (
                      <div className="flex flex-col gap-1">
                        {titled ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <h3 className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-semibold uppercase">{fieldTitle(field, section)}</span>
                              {isTeacherField(field) && field.required ? (
                                <span className="text-destructive-text" aria-hidden="true">
                                  *
                                </span>
                              ) : null}
                            </h3>
                            {statusNode}
                          </div>
                        ) : null}
                        {helpId ? (
                          <p id={helpId} data-field-help="" className="text-sm text-muted-foreground">
                            {field.help}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="flex flex-col gap-3">
                      {commentsOn(field).map((comment) => (
                        <CommentCard key={comment.index} comment={comment}>
                          {comment.changed ? <Badge variant="success">Cambiado</Badge> : null}
                        </CommentCard>
                      ))}
                      {isTeacherField(field) ? (
                        <Field id={`field-${field.id}`} data-invalid={fieldErrors.length > 0}>
                          <FieldLabel htmlFor={`input-${field.id}`} required={field.required} className="sr-only">
                            {fieldTitle(field, section)}
                          </FieldLabel>
                          <OptionFieldProvider fieldKey={field.key}>
                            <FieldResponseEditor
                              required={field.required}
                              rewrite={field.teacher_edits}
                              rowTables={(field as SyllabusField & { row_tables?: boolean[] }).row_tables}
                              template={field.template}
                              label={fieldTitle(field, section)}
                              value={field.value}
                              id={`input-${field.id}`}
                              describedBy={helpId}
                              disabled={disabled}
                              answers={conditions.answers}
                              aside={titled ? undefined : statusNode}
                              onValueChange={(value) => onValueChange?.(field, value)}
                            />
                          </OptionFieldProvider>
                        </Field>
                      ) : (
                        <div className="flex cursor-not-allowed flex-col gap-2" data-locked-field={field.id} aria-disabled="true">
                          <FieldView id={`field-${field.id}`} field={field} bare />
                          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Lock className="size-3.5" aria-hidden="true" />
                            Bloqueado: Este campo no requiere cambios
                          </p>
                        </div>
                      )}
                      <FieldError errors={fieldErrors} />
                    </div>
                  </div>
                )
              })}
              {deliveryDate && section.id === deliverySectionId ? (
                <div data-field-key="fecha_entrega" className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold uppercase">Fecha de entrega</span>
                      <span className="text-destructive-text" aria-hidden="true">
                        *
                      </span>
                    </h3>
                    {saveStatusNode(deliveryDate.status)}
                  </div>
                  <Field id="field-fecha_entrega" data-invalid={deliveryErrors(section).length > 0} className="max-w-xs">
                    <FieldLabel htmlFor="input-fecha_entrega" required className="sr-only">
                      Fecha de entrega
                    </FieldLabel>
                    <DatePicker
                      id="input-fecha_entrega"
                      required
                      disabled={disabled}
                      value={deliveryDate.value ?? ""}
                      ariaInvalid={deliveryErrors(section).length > 0}
                      onValueChange={(date) => {
                        if (date) deliveryDate.onChange(date)
                      }}
                    />
                    <FieldError errors={deliveryErrors(section)} />
                  </Field>
                </div>
              ) : null}
            </div>
          </FieldGroup>
        </section>
      ))}
      {previousSection || nextSection || finalAction ? (
        <nav className="-mt-4 flex items-center justify-between gap-2" aria-label="Secciones anterior y siguiente">
          {previousSection ? (
            <Button type="button" variant="outline" onClick={() => goToSection(previousSection.id)}>
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Anterior
            </Button>
          ) : (
            <span />
          )}
          {nextSection ? (
            <Button type="button" variant="outline" onClick={() => advance(nextSection.id)}>
              Siguiente
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          ) : finalAction}
        </nav>
      ) : null}
    </LinkedListsProvider>
  )
}
