import { conditionSources, type ConditionSource, type ResponseCondition } from "@/lib/responseConditions"
import { conditionData } from "@/lib/templateGoals"
import { CONDITION_TEST_LABELS, TESTS_OF, systemDatum, systemSource, takesOptions, takesValue, testsOfDatum, runtimeRulesOf, type ConditionTest, type RuntimeRule } from "@silabos/shared/lib/conditions"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type SourceField = { id: string; label: string; content: DocumentNode }
type SourceSection = { fields: SourceField[] }

export const STALE_CONDITION = "La pregunta de la condición ya no está antes de esta"
export const STALE_DATUM = "El dato de la condición ya no existe"
export const STALE_OPTION = "La opción de la condición ya no existe"

export const questionName = (field: { label: string }): string => field.label.trim() || "Pregunta sin nombre"

export const quotedNames = (names: string[]): string => {
  const quoted = names.map((name) => `«${name}»`)
  return quoted.length > 1 ? `${quoted.slice(0, -1).join(", ")} y ${quoted.at(-1)}` : (quoted[0] ?? "")
}

/** No question can have this key, so a datum is never taken for one. */
const DATA_FIELD = "sistema:"

const dataSources = (): ConditionSource[] =>
  conditionData().map(({ key, label, numeric }, index) => ({ id: systemSource(key), label, options: [], field: DATA_FIELD, index, kind: numeric ? "numero" : "texto" }))

export const isDatumSource = (source: ConditionSource): boolean => source.id !== null && systemDatum(source.id) !== null

export const testsOfSource = (source: ConditionSource): ConditionTest[] => (isDatumSource(source) ? testsOfDatum(source.kind === "numero") : TESTS_OF[source.kind])

export const conditionSourcesBefore = (sections: SourceSection[], fieldId: string, every = true): ConditionSource[] => {
  const fields = sections.flatMap((section) => section.fields)
  const position = fields.findIndex((field) => field.id === fieldId)
  return position < 0 ? [] : [...conditionSources(fields.slice(0, position), every), ...(every ? dataSources() : [])]
}

export const conditionSourceOf = (condition: ResponseCondition | null | undefined, sources: ConditionSource[]): ConditionSource | null =>
  condition ? sources.find((source) => source.id === condition.response) ?? null : null

export const STALE_TEST = "La comparación de la condición ya no sirve con esa pregunta"
export const MISSING_VALUE = "Escriba con qué se compara la condición"

export const conditionProblem = (condition: ResponseCondition, sources: ConditionSource[]): string | null => {
  for (const rule of runtimeRulesOf(condition)) {
    const source = sources.find((item) => item.id === rule.response)
    if (!source) return systemDatum(rule.response) === null ? STALE_CONDITION : STALE_DATUM
    if (!testsOfSource(source).includes(rule.test)) return STALE_TEST
    if (takesOptions(rule.test)) {
      if (!(rule.options ?? []).every((option) => source.options.some((item) => item.const === option))) return STALE_OPTION
      if ((rule.options ?? []).length === 0) return STALE_OPTION
    } else if (takesValue(rule.test)) {
      const value = (rule.value ?? "").trim()
      if (value === "") return MISSING_VALUE
      if (source.kind === "numero" && Number.isNaN(Number(value.replace(",", ".")))) return MISSING_VALUE
    }
  }
  return null
}

const ruleText = (rule: RuntimeRule, sources: ConditionSource[]): string => {
  const source = sources.find((item) => item.id === rule.response)
  const what = takesOptions(rule.test) ? (rule.options ?? []).map((option) => `«${source?.options.find((item) => item.const === option)?.title ?? option}»`).join(" o ") : takesValue(rule.test) ? `«${rule.value ?? ""}»` : ""
  return `«${source?.label ?? "Pregunta"}» ${CONDITION_TEST_LABELS[rule.test]}${what ? ` ${what}` : ""}`
}

/** The sentence a condition with several rules or any comparison shows: «Se muestra si: «A» es mayor que «3» y «B» contiene «x»». */
export const richConditionText = (condition: ResponseCondition, sources: ConditionSource[]): string =>
  `Se muestra si: ${runtimeRulesOf(condition).map((rule) => ruleText(rule, sources)).join(condition.union === "y" ? " y " : " o ")}`

export const conditionText = (source: ConditionSource, options: string[]): string => {
  const titles = source.options.filter((option) => options.includes(option.const)).map((option) => `«${option.title}»`)
  return `Se muestra si: «${source.label}» es ${titles.join(" o ")}`
}
