import { conditionSources, type ConditionSource, type ResponseCondition } from "@/lib/responseConditions"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import type { SystemRule } from "@silabos/shared/schemas/templateForm"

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

const RULE_MET: Record<SystemRule["regla"], (value: string) => string> = {
  existe: () => "existe",
  diferente: (value) => `es diferente de ${value}`,
  igual: (value) => `es igual a ${value}`,
  mayor: (value) => `es mayor que ${value}`,
  menor: (value) => `es menor que ${value}`,
}

const RULE_UNMET: Record<SystemRule["regla"], (value: string) => string> = {
  existe: () => "no existe",
  diferente: (value) => `es igual a ${value}`,
  igual: (value) => `es diferente de ${value}`,
  mayor: (value) => `no es mayor que ${value}`,
  menor: (value) => `no es menor que ${value}`,
}

/** The tag of a question shown by a system rule repeats the rule: the first option is «se cumple», the second its opposite. */
export const ruleConditionText = (dataLabel: string, rule: SystemRule, source: ConditionSource, options: string[]): string => {
  const value = (rule.valor ?? "").trim()
  const [met, unmet] = source.options
  const parts = [met && options.includes(met.const) ? RULE_MET[rule.regla](value) : null, unmet && options.includes(unmet.const) ? RULE_UNMET[rule.regla](value) : null].filter(Boolean)
  return `Se muestra si: «${dataLabel}» ${parts.join(" o ")}`
}
