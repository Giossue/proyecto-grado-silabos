import { conditionSources, type ConditionSource, type ResponseCondition } from "@/lib/responseConditions"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type SourceField = { id: string; label: string; content: DocumentNode }
type SourceSection = { fields: SourceField[] }

export const STALE_CONDITION = "La pregunta de la condición ya no está antes de esta"

export const conditionSourcesBefore = (sections: SourceSection[], fieldId: string): ConditionSource[] => {
  const fields = sections.flatMap((section) => section.fields)
  const position = fields.findIndex((field) => field.id === fieldId)
  return position < 0 ? [] : conditionSources(fields.slice(0, position))
}

export const conditionSourceOf = (condition: ResponseCondition | null | undefined, sources: ConditionSource[]): ConditionSource | null =>
  condition ? sources.find((source) => source.id === condition.response) ?? null : null

export const conditionText = (source: ConditionSource, options: string[]): string => {
  const titles = source.options.filter((option) => options.includes(option.const)).map((option) => `«${option.title}»`)
  return `Se muestra si: «${source.label}» es ${titles.join(" o ")}`
}
