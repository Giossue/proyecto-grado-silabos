"use client"

import { ArrowLeft, ArrowRight, LoaderCircle, Lock, SaveCheck } from "lucide-react"
import { useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import type { SyllabusDetail, SyllabusField } from "@/api/syllabi"
import { CommentCard } from "@/components/domain/syllabus/CorrectionComments"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { freeTextPlain } from "@/components/domain/syllabus/freeTextRender"
import { OptionFieldProvider } from "@/components/domain/syllabus/OptionBankContext"
import { QuestionAnswer } from "@/components/domain/syllabus/QuestionAnswer"
import { SyllabusSteps } from "@/components/domain/syllabus/SyllabusSteps"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PHONE, useMediaQuery } from "@/hooks/useMediaQuery"
import { focusCellControl } from "@/lib/cellFocus"
import { focusWritable } from "@/lib/focusWritable"
import { responseNodes, responseShown, syllabusConditions } from "@/lib/responseConditions"
import { fieldTitle, isTeacherField, labelShown, teacherFormFields } from "@/lib/syllabusForm"
import { pendingCells, responseAnswered, responseAttrs, responseNeedsOptions, responseProblem, responseRequired, TABLE_KIND, WRONG_CELLS } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { scrollBehavior } from "@/lib/motion"
import { cn, withoutFinalPeriod } from "@/lib/utils"
import type { TeacherComment } from "@/lib/reviewComments"

const SAME_FIELDS = "[&_:is([data-slot=input],[data-slot=textarea],[data-slot=select-trigger],[data-slot=popover-trigger],.free-text-editor)]:[--control:var(--form-field)] [&_:is([data-slot=input],[data-slot=textarea],[data-slot=select-trigger],[data-slot=popover-trigger],.free-text-editor)]:[--control-hover:color-mix(in_oklab,var(--form-field),var(--foreground)_5%)] [&_:is([data-slot=input],[data-slot=textarea],[data-slot=select-trigger],[data-slot=popover-trigger],.free-text-editor)]:border-input [&_:is([data-slot=input],[data-slot=textarea],[data-slot=select-trigger],[data-slot=popover-trigger],.free-text-editor)]:shadow-none [&_.free-text-editor]:rounded-lg [&_:is([data-slot=input],[data-slot=textarea],[data-slot=select-trigger],[data-slot=popover-trigger]):disabled]:bg-(--form-blocked) [&_.free-text-editor[data-disabled]]:bg-(--form-blocked) [&_[data-slot=select-trigger][data-disabled]]:bg-(--form-blocked) [--form-field:oklch(0.965_0.002_247.3)] [--form-blocked:color-mix(in_oklab,var(--foreground)_9%,var(--card))] dark:[--form-field:var(--control)] dark:[--form-blocked:color-mix(in_oklab,var(--foreground)_9%,var(--card))]"

type Section = SyllabusDetail["sections"][number]

export type SyllabusTeacherFormProps = {
  sections: Section[]
  disabled?: boolean
  errors?: (fieldId: string) => string[]
  onValueChange?: (field: SyllabusField, value: DocumentNode) => void
  saveStatus?: (fieldId: string) => "saving" | "saved" | undefined
  active?: string
  onActiveChange?: (id: string) => void
  finalAction?: ReactNode
  /** Una sección a la vez: no se pasa a la siguiente hasta llenar los campos obligatorios de las anteriores. */
  sequential?: boolean
  comments?: TeacherComment[]
}

export const HOLD_MESSAGE = "Este campo es obligatorio."

const SURFACE = "rounded-md bg-card shadow-surface ring-1 ring-surface-ring"

const SECTIONS_LABEL = "Secciones del sílabo"

const NO_ERRORS = (): string[] => []

export const documentOf = (field: { template?: DocumentNode | null; value: DocumentNode | null }): DocumentNode | null | undefined => field.value ?? field.template

const awaitsAnswer = (response: DocumentNode): boolean => {
  const attrs = responseAttrs(response)
  if (responseNeedsOptions(attrs)) return false
  if (attrs.kind === TABLE_KIND && responseAnswered(attrs)) return pendingCells(attrs, true).length > 0
  return responseRequired(attrs) && !responseAnswered(attrs)
}

export const isFieldPending = (field: SyllabusField, answers: Record<string, unknown>): boolean => {
  if (field.required && (!field.value || freeTextPlain(field.value).trim() === "")) return true
  return responseNodes(documentOf(field)).some((response) => responseShown(response, answers) && awaitsAnswer(response))
}

export const fieldProblem = (field: SyllabusField, answers: Record<string, unknown>): string | null =>
  responseNodes(documentOf(field))
    .filter((response) => responseShown(response, answers))
    .map((response) => responseProblem(responseAttrs(response)))
    .find((problem) => problem !== null) ?? null

export const isFieldIncomplete = (field: SyllabusField, answers: Record<string, unknown>): boolean => isFieldPending(field, answers) || fieldProblem(field, answers) !== null

function RequiredMark() {
  return (
    <>
      {"\u00a0"}
      <span className="ml-0.5 text-destructive-text" aria-hidden="true" data-required-mark="">
        *
      </span>
    </>
  )
}

function SectionCounts({ missing, pending }: { missing: number; pending: number }) {
  return (
    <>
      {missing > 0 ? (
        <Badge variant="destructive" data-missing-count="">
          {missing}
          <span className="sr-only"> por completar</span>
        </Badge>
      ) : null}
      {pending > 0 ? (
        <span data-comment-count="" className="inline-flex min-w-4.5 h-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[0.7rem] font-semibold leading-none text-destructive-foreground tabular-nums">
          {pending}
          <span className="sr-only"> {pending === 1 ? "comentario" : "comentarios"}</span>
        </span>
      ) : null}
    </>
  )
}

export function SyllabusTeacherForm({
  sections,
  disabled = false,
  errors = NO_ERRORS,
  onValueChange,
  saveStatus,
  active,
  onActiveChange,
  finalAction,
  sequential = false,
  comments = [],
}: SyllabusTeacherFormProps) {
  const compact = useMediaQuery(PHONE)
  const card = useRef<HTMLDivElement>(null)
  const [localActive, setLocalActive] = useState("")
  const [held, setHeld] = useState<string | null>(null)
  const [typing, setTyping] = useState<string | null>(null)
  const activeSectionId = active ?? localActive

  const setActive = (id: string): void => {
    if (active === undefined) setLocalActive(id)
    onActiveChange?.(id)
  }

  const conditions = syllabusConditions(sections, documentOf)
  const shownFields = (section: Section): SyllabusField[] => teacherFormFields(section.fields).filter((field) => !conditions.hidden.has(field.key))
  const visibleSections = sections.filter((section) => shownFields(section).length > 0)
  const currentId = visibleSections.find((section) => section.id === activeSectionId)?.id ?? visibleSections[0]?.id ?? ""
  const shownSections = visibleSections.filter((section) => section.id === currentId)
  const tabbed = visibleSections.length > 1
  const stepped = tabbed && !compact
  const position = visibleSections.findIndex((section) => section.id === currentId)
  const previousSection = visibleSections[position - 1] ?? null
  const nextSection = visibleSections[position + 1] ?? null

  const incompleteIn = (section: Section): SyllabusField[] =>
    shownFields(section).filter((field) => isTeacherField(field) && isFieldIncomplete(field, conditions.answers))
  const incomplete = (section: Section): boolean => incompleteIn(section).length > 0
  const firstIncomplete = sequential ? visibleSections.findIndex(incomplete) : -1
  const reachable = (index: number): boolean => firstIncomplete < 0 || index <= firstIncomplete
  const open = (id: string): void => (reachable(visibleSections.findIndex((section) => section.id === id)) ? setActive(id) : undefined)
  const lockedHint = firstIncomplete < 0 ? "" : `Complete «${visibleSections[firstIncomplete]!.title}» para abrir esta sección`
  const heldHere = (section: Section): boolean => held === section.id && incomplete(section)
  const problemOf = (field: SyllabusField, section: Section): string | null => {
    const problem = isTeacherField(field) ? fieldProblem(field, conditions.answers) : null
    return problem === null || typing === field.id || (problem === WRONG_CELLS && !heldHere(section)) ? null : withoutFinalPeriod(problem)
  }
  const errorsOf = (field: SyllabusField, section: Section): string[] => [
    ...errors(field.id),
    ...[problemOf(field, section)].filter((problem) => problem !== null),
    ...(heldHere(section) && isTeacherField(field) && isFieldPending(field, conditions.answers) ? [HOLD_MESSAGE] : []),
  ]

  const missingIn = (section: Section): number =>
    shownFields(section).filter((field) => errorsOf(field, section).length > 0).length

  const commentsOn = (field: SyllabusField): TeacherComment[] => comments.filter((comment) => comment.field_key === field.key)
  const pendingIn = (section: Section): number => shownFields(section).reduce((count, field) => count + commentsOn(field).length, 0)

  const saveStatusNode = (status: "saving" | "saved" | undefined): ReactNode =>
    status ? (
      <IconTooltip label={status === "saving" ? "Guardando…" : "Guardado"}>
        <span data-save-status="" role="status" className="inline-flex items-center text-muted-foreground/75">
          {status === "saving" ? <LoaderCircle data-slot="spinner" className="size-4 animate-spin" aria-hidden="true" /> : <SaveCheck className="size-4" aria-hidden="true" />}
          <span className="sr-only">{status === "saving" ? "Guardando…" : "Guardado"}</span>
        </span>
      </IconTooltip>
    ) : null

  const goToSection = (id: string): void => {
    flushSync(() => {
      setHeld(null)
      setActive(id)
    })
    const target = stepped ? card.current : document.getElementById(`section-${id}`)
    target?.scrollIntoView({ behavior: scrollBehavior(), block: "start" })
  }

  const write = (field: SyllabusField, value: DocumentNode): void => {
    setTyping(document.getElementById(`field-${field.id}`)?.contains(document.activeElement) ? field.id : null)
    onValueChange?.(field, value)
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
    flushSync(() => {
      setTyping(null)
      setHeld(current.id)
    })
    const first = incompleteIn(current)[0]
    const spot = first ? document.getElementById(`field-${first.id}`) : null
    if (spot) focusWritable(spot)
  }

  return (
    <>
      <div ref={card} className={stepped ? cn("flex min-w-0 scroll-mt-6 flex-col divide-y", SURFACE) : "contents"}>
        {tabbed ? (
          <div data-tour="syllabus-sections" className="w-full shrink-0">
            {compact ? (
              <Select value={currentId} onValueChange={open}>
                <SelectTrigger aria-label={SECTIONS_LABEL} className="w-full min-w-0 bg-card">
                  <SelectValue>
                    <span className="truncate">{visibleSections[position]?.title}</span>
                    {visibleSections[position] ? <SectionCounts missing={missingIn(visibleSections[position])} pending={pendingIn(visibleSections[position])} /> : null}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="max-w-(--radix-select-trigger-width)">
                  {visibleSections.map((section, index) => {
                    const locked = !reachable(index)
                    return (
                      <SelectItem key={section.id} value={section.id} disabled={locked} data-locked={locked ? "" : undefined}>
                        {locked ? <Lock aria-hidden="true" /> : null}
                        <span className="min-w-0">{section.title}</span>
                        {locked ? <span className="sr-only"> (bloqueada: {lockedHint})</span> : null}
                        <SectionCounts missing={missingIn(section)} pending={pendingIn(section)} />
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            ) : (
              <SyllabusSteps
                label={SECTIONS_LABEL}
                current={currentId}
                lockedHint={lockedHint}
                onOpen={open}
                steps={visibleSections.map((section, index) => {
                  const missing = missingIn(section)
                  const pending = pendingIn(section)
                  return {
                    id: section.id,
                    title: section.title,
                    locked: !reachable(index),
                    done: sequential && reachable(index) && !incomplete(section) && missing === 0 && pending === 0,
                    marks: <SectionCounts missing={missing} pending={pending} />,
                  }
                })}
              />
            )}
          </div>
        ) : null}
        {shownSections.map((section) => (
          <section
            key={section.id}
            id={`section-${section.id}`}
            role={stepped ? "tabpanel" : undefined}
            aria-labelledby={stepped ? `section-tab-${section.id}` : undefined}
            aria-label={tabbed && compact ? section.title : undefined}
            onMouseDown={(event) => focusCellControl(event.nativeEvent)}
            className={cn("teacher-form flex scroll-mt-6 flex-col gap-6 px-6 py-6 text-card-foreground", !stepped && SURFACE, SAME_FIELDS)}
          >
            <header className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">
                {section.title}
                {shownFields(section).some((field) => isTeacherField(field) && field.required && !labelShown(field)) ? (
                  <RequiredMark />
                ) : null}
              </h2>
              {section.description ? <p className="text-sm text-muted-foreground">{section.description}</p> : null}
            </header>
            <FieldGroup>
              <div className="flex flex-col divide-y">
                {shownFields(section).map((field) => {
                  const fieldErrors = errorsOf(field, section)
                  const statusNode = saveStatusNode(isTeacherField(field) ? saveStatus?.(field.id) : undefined)
                  const titled = labelShown(field)
                  const helpId = isTeacherField(field) && field.help?.trim() ? `help-${field.id}` : undefined
                  return (
                    <div key={field.id} data-field-key={field.key} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                      {titled || helpId ? (
                        <div className="flex flex-col gap-1">
                          {titled ? (
                            <div className="flex flex-wrap items-center gap-3">
                              <h3>
                                <span className="text-base font-semibold">{fieldTitle(field, section)}</span>
                                {isTeacherField(field) && field.required ? (
                                  <RequiredMark />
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
                          <CommentCard key={comment.index} comment={comment} inField />
                        ))}
                        {isTeacherField(field) ? (
                          <Field id={`field-${field.id}`} data-invalid={fieldErrors.length > 0} className="data-[invalid=true]:text-card-foreground" onBlur={() => setTyping(null)}>
                            <FieldLabel htmlFor={`input-${field.id}`} required={field.required} className="sr-only">
                              {fieldTitle(field, section)}
                            </FieldLabel>
                            <OptionFieldProvider fieldKey={field.key}>
                              <QuestionAnswer
                                id={`input-${field.id}`}
                                field={field}
                                label={fieldTitle(field, section)}
                                describedBy={helpId}
                                disabled={disabled}
                                onValueChange={(value) => write(field, value)}
                              />
                              {titled ? null : statusNode}
                            </OptionFieldProvider>
                            <FieldError errors={fieldErrors} />
                          </Field>
                        ) : (
                          <>
                            <div id={`field-${field.id}`} data-locked-field={field.id}>
                              <FreeTextContent value={field.document ?? field.value} />
                            </div>
                            <FieldError errors={fieldErrors} />
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </FieldGroup>
          </section>
        ))}
      </div>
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
    </>
  )
}
