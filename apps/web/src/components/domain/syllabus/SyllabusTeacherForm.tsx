"use client"

import { ArrowLeft, ArrowRight, Check, LoaderCircle, Lock } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import type { SyllabusDetail, SyllabusField } from "@/api/syllabi"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { FieldView } from "@/components/domain/syllabus/FieldView"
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
import { fieldTitle, isTeacherField, teacherFormFields } from "@/lib/syllabusForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { scrollBehavior } from "@/lib/motion"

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
}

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
}: SyllabusTeacherFormProps) {
  const [localActive, setLocalActive] = useState("")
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
  const position = visibleSections.findIndex((section) => section.id === currentId)
  const previousSection = visibleSections[position - 1] ?? null
  const nextSection = visibleSections[position + 1] ?? null

  const missingIn = (section: Section): number =>
    shownFields(section).filter((field) => errors(field.id).length > 0).length +
    (deliveryDate && section.id === deliverySectionId && (deliveryDate.errors ?? []).length > 0 ? 1 : 0)

  const saveStatusNode = (status: "saving" | "saved" | undefined): ReactNode =>
    status ? (
      <span data-save-status="" role="status" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        {status === "saving" ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <Check className="size-3.5" aria-hidden="true" />}
        {status === "saving" ? "Guardando…" : "Guardado"}
      </span>
    ) : null

  const goToSection = (id: string): void => {
    flushSync(() => setActive(id))
    document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: scrollBehavior(), block: "start" })
  }

  return (
    <LinkedListsProvider fields={linkedFields}>
      {visibleSections.length > 1 ? (
        <Tabs value={currentId} className="w-full shrink-0" onValueChange={setActive}>
          <TabsList className="h-auto w-full flex-wrap justify-start" aria-label="Secciones del sílabo">
            {visibleSections.map((section) => {
              const missing = missingIn(section)
              return (
                <TabsTrigger key={section.id} value={section.id} className="h-(--control-height-sm) max-w-64 flex-none px-3 aria-selected:font-semibold">
                  <span className="truncate">{section.title}</span>
                  {missing > 0 ? (
                    <Badge variant="destructive" data-missing-count="">
                      {missing}
                      <span className="sr-only"> por completar</span>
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
          onMouseDown={(event) => focusCellControl(event.nativeEvent)}
          className="teacher-form flex scroll-mt-6 [&_[data-slot=field-label]]:uppercase flex-col gap-6 rounded-md bg-card px-6 py-6 text-card-foreground shadow-surface ring-1 ring-surface-ring"
        >
          <header className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold uppercase">{section.title}</h2>
            {section.description ? <p className="text-sm text-muted-foreground">{section.description}</p> : null}
          </header>
          <FieldGroup>
            <div className="flex flex-col divide-y">
              {shownFields(section).map((field) => {
                const fieldErrors = errors(field.id)
                const statusNode = saveStatusNode(isTeacherField(field) ? saveStatus?.(field.id) : undefined)
                const titled = field.label.trim() !== ""
                const helpId = isTeacherField(field) && field.help?.trim() ? `help-${field.id}` : undefined
                return (
                  <div key={field.id} data-field-key={field.key} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                    {titled || helpId ? (
                      <div className="flex flex-col gap-1">
                        {titled ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <h3 className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-semibold uppercase">{fieldTitle(field, section)}</span>
                              {isTeacherField(field) ? (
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
                      {isTeacherField(field) ? (
                        <Field id={`field-${field.id}`} data-invalid={fieldErrors.length > 0}>
                          <FieldLabel htmlFor={`input-${field.id}`} required className="sr-only">
                            {fieldTitle(field, section)}
                          </FieldLabel>
                          <OptionFieldProvider fieldKey={field.key}>
                            <FieldResponseEditor
                              required
                              rewrite={field.teacher_edits}
                              options={field.teacher_options}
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
                  <Field id="field-fecha_entrega" data-invalid={(deliveryDate.errors ?? []).length > 0} className="max-w-xs">
                    <FieldLabel htmlFor="input-fecha_entrega" required className="sr-only">
                      Fecha de entrega
                    </FieldLabel>
                    <DatePicker
                      id="input-fecha_entrega"
                      required
                      disabled={disabled}
                      value={deliveryDate.value ?? ""}
                      ariaInvalid={(deliveryDate.errors ?? []).length > 0}
                      onValueChange={(date) => {
                        if (date) deliveryDate.onChange(date)
                      }}
                    />
                    <FieldError errors={deliveryDate.errors ?? []} />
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
            <Button type="button" variant="outline" onClick={() => goToSection(nextSection.id)}>
              Siguiente
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          ) : finalAction}
        </nav>
      ) : null}
    </LinkedListsProvider>
  )
}
