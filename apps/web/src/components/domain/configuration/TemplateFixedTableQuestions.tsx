"use client"

import { Plus, Trash2 } from "lucide-react"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { newKey, newOption } from "@/lib/templateSchema"
import type { FixedQuestion } from "@silabos/shared/schemas/template"

type AnswerKind = "si-no" | "una" | "corta" | "larga" | "numero"

const YES_NO = [{ value: "si", label: "Sí" }, { value: "no", label: "No" }]
const ALWAYS = ""
export const NEW_QUESTION = "__nueva"
const KINDS: Array<{ value: AnswerKind; label: string }> = [
  { value: "si-no", label: "Sí o no" },
  { value: "una", label: "Elegir una" },
  { value: "corta", label: "Texto corto" },
  { value: "larga", label: "Texto largo" },
]

const yesNo = (question: FixedQuestion): boolean =>
  question.type === "choice" && JSON.stringify((question.options ?? []).map(({ value, label }) => ({ value, label }))) === JSON.stringify(YES_NO)

export const answerKind = (question: FixedQuestion): AnswerKind => {
  if (question.type === "number") return "numero"
  if (question.type === "choice") return yesNo(question) ? "si-no" : "una"
  return question.multiline ? "larga" : "corta"
}

const withKind = (question: FixedQuestion, kind: AnswerKind): FixedQuestion => {
  const base = { key: question.key, title: question.title, ...(question.show_if ? { show_if: question.show_if } : {}) }
  if (kind === "si-no") return { ...base, type: "choice", options: YES_NO }
  if (kind === "una") return { ...base, type: "choice", options: question.type === "choice" && !yesNo(question) ? question.options : [{ value: "opcion_1", label: "Opción 1" }] }
  return { ...base, type: "text", max_length: question.type === "text" ? (question.max_length ?? 1000) : 1000, multiline: kind === "larga" }
}

export const newQuestion = (taken: string[], choice: boolean): FixedQuestion =>
  choice ? { key: newKey(taken, "pregunta"), title: "", type: "choice", options: YES_NO } : { key: newKey(taken, "pregunta"), title: "", type: "text", max_length: 1000, multiline: false }

export const questionLabel = (question: FixedQuestion, index: number): string => question.title.trim() || `Pregunta ${index + 1} (sin texto)`

type PickerProps = {
  value: string
  questions: FixedQuestion[]
  choiceOnly: boolean
  disabled: boolean
  primary?: boolean
  onPick: (key: string) => void
}

export function QuestionPicker({ value, questions, choiceOnly, disabled, primary, onPick }: PickerProps) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>Pregunta</FieldLabel>
      <NativeSelect id={id} value={value} disabled={disabled} data-question-pick onChange={(event) => onPick(event.target.value)} {...(primary ? { "data-layout-primary": "" } : {})}>
        {questions.map((question, index) => (!choiceOnly || question.type === "choice" || question.key === value ? <NativeSelectOption key={question.key} value={question.key}>{questionLabel(question, index)}</NativeSelectOption> : null))}
        {questions.some((question) => question.key === value) ? null : <NativeSelectOption value={value}>{value}</NativeSelectOption>}
        <NativeSelectOption value={NEW_QUESTION}>Nueva pregunta</NativeSelectOption>
      </NativeSelect>
    </Field>
  )
}

type EditorProps = {
  questionKey: string
  questions: FixedQuestion[]
  errors: Record<string, string[]>
  choiceOnly: boolean
  disabled: boolean
  onChange: (questions: FixedQuestion[]) => void
}

export function FixedQuestionEditor({ questionKey, questions, errors, choiceOnly, disabled, onChange }: EditorProps) {
  const id = useId()
  const index = questions.findIndex((item) => item.key === questionKey)
  const question = questions[index]
  if (!question) return null
  const kind = answerKind(question)
  const change = (next: FixedQuestion): void => onChange(questions.map((item, at) => (at === index ? next : item)))
  const failures = (name: string): string[] | undefined => errors[`questions.${index}.${name}`]
  const conditions = questions.filter((item) => item.key !== question.key && item.type === "choice")
  const condition = conditions.find((item) => item.key === question.show_if?.question)
  const kinds = choiceOnly ? KINDS.filter((item) => item.value === "si-no" || item.value === "una") : KINDS

  return (
    <div className="flex flex-col gap-3 border-l-2 pl-3" data-question-editor={question.key}>
      <div className="flex flex-wrap items-end gap-3">
        <Field className="min-w-56 flex-1" data-invalid={failures("title") ? true : undefined}>
          <FieldLabel htmlFor={`${id}-title`}>Texto de la pregunta</FieldLabel>
          <Input id={`${id}-title`} value={question.title} maxLength={300} disabled={disabled} data-question-title onChange={(event) => change({ ...question, title: event.target.value })} />
          <FieldError errors={failures("title")} />
        </Field>
        <Field className="sm:w-44">
          <FieldLabel htmlFor={`${id}-kind`}>Tipo de respuesta</FieldLabel>
          <NativeSelect id={`${id}-kind`} value={kind} disabled={disabled} data-question-kind onChange={(event) => change(withKind(question, event.target.value as AnswerKind))}>
            {kind === "numero" ? <NativeSelectOption value="numero">Número</NativeSelectOption> : null}
            {kinds.map((item) => <NativeSelectOption key={item.value} value={item.value}>{item.label}</NativeSelectOption>)}
          </NativeSelect>
          <FieldError errors={failures("type")} />
        </Field>
        {kind === "corta" || kind === "larga" ? (
          <Field className="w-40" data-invalid={failures("max_length") ? true : undefined}>
            <FieldLabel htmlFor={`${id}-max`}>Máximo de caracteres</FieldLabel>
            <Input
              id={`${id}-max`}
              type="number"
              inputMode="numeric"
              min={1}
              max={20000}
              value={question.max_length === undefined ? "" : String(question.max_length)}
              disabled={disabled}
              data-question-max
              onChange={(event) => change({ ...question, max_length: event.target.value === "" ? undefined : Number(event.target.value) })}
            />
            <FieldError errors={failures("max_length")} />
          </Field>
        ) : null}
      </div>
      {kind === "una" ? (
        <div className="flex flex-col gap-2">
          {(question.options ?? []).map((option, at) => (
            <div key={at} className="flex items-end gap-2">
              <Field className="max-w-sm" data-invalid={failures(`options.${at}.label`) ? true : undefined}>
                <FieldLabel htmlFor={`${id}-option-${at}`}>{`Opción ${at + 1}`}</FieldLabel>
                <Input id={`${id}-option-${at}`} value={option.label} maxLength={300} disabled={disabled} onChange={(event) => change({ ...question, options: (question.options ?? []).map((item, place) => (place === at ? { ...item, label: event.target.value } : item)) })} />
                <FieldError errors={failures(`options.${at}.label`)} />
              </Field>
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => change({ ...question, options: (question.options ?? []).filter((_, place) => place !== at) })}>
                <Trash2 data-icon="inline-start" aria-hidden="true" />
                Quitar opción
              </Button>
            </div>
          ))}
          <FieldError errors={failures("options")} />
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => {
                const [value, label] = newOption((question.options ?? []).map((item) => item.value ?? ""))
                change({ ...question, options: [...(question.options ?? []), { value, label }] })
              }}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              Agregar opción
            </Button>
          </div>
        </div>
      ) : null}
      {conditions.length > 0 || question.show_if ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field className="sm:w-64">
            <FieldLabel htmlFor={`${id}-show`}>Mostrar solo si</FieldLabel>
            <NativeSelect
              id={`${id}-show`}
              value={question.show_if?.question ?? ALWAYS}
              disabled={disabled}
              data-question-condition
              onChange={(event) => {
                const target = conditions.find((item) => item.key === event.target.value)
                change({ ...question, show_if: target ? { question: target.key, equals: target.options?.[0]?.value ?? "" } : null })
              }}
            >
              <NativeSelectOption value={ALWAYS}>Siempre se muestra</NativeSelectOption>
              {conditions.map((item) => <NativeSelectOption key={item.key} value={item.key}>{questionLabel(item, questions.indexOf(item))}</NativeSelectOption>)}
            </NativeSelect>
            <FieldError errors={failures("show_if")} />
          </Field>
          {question.show_if ? (
            <Field className="sm:w-44">
              <FieldLabel htmlFor={`${id}-equals`}>La respuesta es</FieldLabel>
              <NativeSelect id={`${id}-equals`} value={question.show_if.equals} disabled={disabled} data-question-equals onChange={(event) => change({ ...question, show_if: { question: question.show_if!.question, equals: event.target.value } })}>
                {(condition?.options ?? []).map((option) => <NativeSelectOption key={option.value} value={option.value ?? ""}>{option.label}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
