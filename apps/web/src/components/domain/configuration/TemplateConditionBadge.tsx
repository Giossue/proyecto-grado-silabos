"use client"

import { Check, ListFilter, Trash2, TriangleAlert } from "lucide-react"
import { useId, useState, type FormEvent } from "react"
import { appliedCondition, conditionComplete, conditionSourceOf, conditionSourcesBefore, conditionText, currentChoice, NO_EARLIER_QUESTION, STALE_CONDITION } from "@/components/domain/configuration/templateConditionSources"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { conditionOf, conditionSourceKey, type ConditionChoice } from "@/lib/responseConditions"

type TemplateConditionBadgeProps = { fieldId: string; sectionId: string; draft: TemplateDraft; emptyText?: string }
type TemplateConditionTagProps = { fieldId: string; sectionId: string; draft: TemplateDraft; onOpen: () => void }

const LABEL = "Mostrar solo si…"
const STALE_HELP = `${STALE_CONDITION}. Elija otra pregunta o quite la condición`
const MISSING_QUESTION = "Elija una pregunta"
const MISSING_OPTION = "Elija al menos una opción"
const BADGE = "max-w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"

const conditionState = (draft: TemplateDraft, sectionId: string, fieldId: string) => {
  const field = draft.sections.find((section) => section.id === sectionId)?.fields.find((item) => item.id === fieldId)
  if (!field) return null
  const condition = conditionOf(field.show_if)
  const sources = conditionSourcesBefore(draft.sections, fieldId)
  const source = conditionSourceOf(condition, sources)
  const problem = draft.problems.find((item) => item.target === "field" && item.id === fieldId && item.path.endsWith(".show_if"))
  const warning = !condition ? "" : !source ? STALE_CONDITION : problem?.message ?? ""
  const shown = warning || (condition && source ? conditionText(source, condition.options) : "")
  return { condition, sources, warning, shown }
}

export function TemplateConditionTag({ fieldId, sectionId, draft, onOpen }: TemplateConditionTagProps) {
  const state = conditionState(draft, sectionId, fieldId)
  if (!state?.condition) return null

  return (
    <Badge asChild variant={state.warning ? "warning" : "secondary"}>
      <button type="button" className={BADGE} data-condition-tag={fieldId} data-condition-stale={state.warning ? true : undefined} onClick={onOpen}>
        {state.warning ? <TriangleAlert aria-hidden="true" /> : <ListFilter aria-hidden="true" />}
        <span className="truncate">{state.shown}</span>
      </button>
    </Badge>
  )
}

export function TemplateConditionBadge({ fieldId, sectionId, draft, emptyText = LABEL }: TemplateConditionBadgeProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState<ConditionChoice>({ source: "", options: [] })
  const [tried, setTried] = useState(false)
  const state = conditionState(draft, sectionId, fieldId)
  if (!state) return null

  const { condition, sources, warning } = state
  const text = state.shown || emptyText
  const selected = appliedCondition(sources, choice).source
  const complete = conditionComplete(sources, choice)
  const blocked = !condition && sources.length === 0
  const reasonId = `${id}-reason`

  const toggleOpen = (next: boolean): void => {
    if (next) setChoice(currentChoice(condition, sources))
    setTried(false)
    setOpen(next)
  }
  const toggle = (key: string, checked: boolean | "indeterminate"): void => {
    const options = checked === true ? [...choice.options, key] : choice.options.filter((item) => item !== key)
    setChoice({ ...choice, options: selected ? selected.options.map((option) => option.const).filter((item) => options.includes(item)) : options })
  }
  const apply = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (!complete) {
      setTried(true)
      const first = event.currentTarget.querySelector<HTMLElement>(selected ? "[data-condition-answer]" : "[data-condition-question]")
      first?.focus()
      return
    }
    const applied = appliedCondition(sources, choice)
    draft.setFieldCondition(fieldId, applied.source, applied.options)
    setOpen(false)
  }
  const remove = (): void => {
    draft.setFieldCondition(fieldId, null, [])
    setOpen(false)
  }

  const badge = (
    <Badge asChild variant={warning ? "warning" : condition ? "secondary" : "outline"}>
      <button
        type="button"
        className={BADGE}
        disabled={blocked || !draft.editable}
        aria-describedby={blocked ? reasonId : undefined}
        data-condition-badge={fieldId}
        data-condition-stale={warning ? true : undefined}
      >
        {warning ? <TriangleAlert aria-hidden="true" /> : <ListFilter aria-hidden="true" />}
        <span className="truncate">{text}</span>
      </button>
    </Badge>
  )

  if (blocked) {
    return (
      <>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex max-w-full" tabIndex={0}>
                {badge}
              </span>
            </TooltipTrigger>
            <TooltipContent>{NO_EARLIER_QUESTION}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <span id={reasonId} className="sr-only">
          {NO_EARLIER_QUESTION}
        </span>
      </>
    )
  }

  return (
    <Popover open={open} onOpenChange={toggleOpen}>
      <PopoverTrigger asChild>{badge}</PopoverTrigger>
      <PopoverContent align="start" className="max-h-(--overlay-max-height) w-80 overflow-y-auto">
        <form noValidate onSubmit={apply}>
          <FieldGroup>
            {warning ? <FieldDescription data-condition-warning>{warning === STALE_CONDITION ? STALE_HELP : warning}</FieldDescription> : null}
            <Field>
              <FieldLabel htmlFor={`${id}-question`}>Pregunta</FieldLabel>
              <Select value={choice.source} disabled={sources.length === 0} onValueChange={(next) => setChoice({ source: next, options: [] })}>
                <SelectTrigger id={`${id}-question`} className="w-full" data-condition-question>
                  <SelectValue placeholder="Elija una pregunta" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {sources.map((item) => (
                      <SelectItem key={conditionSourceKey(item)} value={conditionSourceKey(item)}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {sources.length === 0 ? <FieldDescription>{NO_EARLIER_QUESTION}</FieldDescription> : null}
              {tried && !selected ? <FieldError>{MISSING_QUESTION}</FieldError> : null}
            </Field>
            {selected ? (
              <FieldSet className="gap-3">
                <FieldLegend variant="label" className="mb-0">
                  es
                </FieldLegend>
                {selected.options.map((option) => (
                  <Field key={option.const} orientation="horizontal">
                    <Checkbox
                      id={`${id}-${option.const}`}
                      checked={choice.options.includes(option.const)}
                      data-condition-answer={option.const}
                      onCheckedChange={(checked) => toggle(option.const, checked)}
                    />
                    <FieldLabel htmlFor={`${id}-${option.const}`} className="font-normal">
                      {option.title}
                    </FieldLabel>
                  </Field>
                ))}
                {tried && choice.options.length === 0 ? <FieldError>{MISSING_OPTION}</FieldError> : null}
              </FieldSet>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" className="w-fit" data-condition-done>
                <Check data-icon="inline-start" aria-hidden="true" />
                Listo
              </Button>
              {condition ? (
                <Button type="button" variant="outline" size="sm" className="w-fit" data-condition-remove onClick={remove}>
                  <Trash2 data-icon="inline-start" aria-hidden="true" />
                  Quitar condición
                </Button>
              ) : null}
            </div>
          </FieldGroup>
        </form>
      </PopoverContent>
    </Popover>
  )
}
