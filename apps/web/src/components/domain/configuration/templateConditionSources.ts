import { conditionSourceKey, conditionSources, type ConditionChoice, type ConditionSource, type ResponseCondition } from "@/lib/responseConditions"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type SourceField = { id: string; label: string; content: DocumentNode }
type SourceSection = { fields: SourceField[] }
export type AppliedCondition = { source: ConditionSource | null; options: string[] }

export const STALE_CONDITION = "La pregunta de la condición ya no está antes de esta"
export const NO_EARLIER_QUESTION = "Antes de esta no hay preguntas con opciones"

export const conditionSourcesBefore = (sections: SourceSection[], fieldId: string): ConditionSource[] => {
  const fields = sections.flatMap((section) => section.fields)
  const position = fields.findIndex((field) => field.id === fieldId)
  return position < 0 ? [] : conditionSources(fields.slice(0, position))
}

export const appliedCondition = (sources: ConditionSource[], choice: ConditionChoice): AppliedCondition => {
  const source = sources.find((item) => conditionSourceKey(item) === choice.source) ?? null
  return { source, options: source ? choice.options : [] }
}

export const conditionComplete = (sources: ConditionSource[], choice: ConditionChoice): boolean => {
  const { source, options } = appliedCondition(sources, choice)
  return source !== null && options.some((key) => source.options.some((option) => option.const === key))
}

export const conditionSourceOf = (condition: ResponseCondition | null | undefined, sources: ConditionSource[]): ConditionSource | null =>
  condition ? sources.find((source) => source.id === condition.response) ?? null : null

export const currentChoice = (condition: ResponseCondition | null | undefined, sources: ConditionSource[]): ConditionChoice => {
  const source = conditionSourceOf(condition, sources)
  if (!source || !condition) return { source: "", options: [] }
  return { source: conditionSourceKey(source), options: condition.options.filter((key) => source.options.some((option) => option.const === key)) }
}

export const conditionText = (source: ConditionSource, options: string[]): string => {
  const titles = source.options.filter((option) => options.includes(option.const)).map((option) => `«${option.title}»`)
  return `Se muestra si: «${source.label}» es ${titles.join(" o ")}`
}
