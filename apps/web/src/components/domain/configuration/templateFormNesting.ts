import type { TemplateField } from "@/api/template"
import { conditionSources, responseIds } from "@/lib/responseConditions"
import { runtimeRulesOf } from "@silabos/shared/lib/conditions"

type Nested = Pick<TemplateField, "id" | "label" | "content" | "show_if">

const shows = (field: Nested, other: Nested): boolean => Boolean(other.show_if) && conditionSources([field]).some(({ id }) => id !== null && id === other.show_if!.response)

const parentOf = <F extends Nested>(fields: F[], field: F): F | undefined => fields.slice(0, fields.indexOf(field)).find((item) => shows(item, field))

const isUnder = <F extends Nested>(fields: F[], field: F, ancestor: F): boolean => {
  for (let parent = parentOf(fields, field); parent; parent = parentOf(fields, parent)) if (parent === ancestor) return true
  return false
}

export const blockEnd = <F extends Nested>(fields: F[], index: number): number => {
  let end = index + 1
  while (fields[end] && isUnder(fields, fields[end]!, fields[index]!)) end++
  return end
}

const nestedIn = <F extends Nested>(fields: F[], index: number): F | undefined => {
  const parent = parentOf(fields, fields[index]!)
  return parent && index < blockEnd(fields, fields.indexOf(parent)) ? parent : undefined
}

export const nestingOf = <F extends Nested>(fields: F[], index: number): number => {
  const parent = nestedIn(fields, index)
  return parent ? nestingOf(fields, fields.indexOf(parent)) + 1 : 0
}

export const numberOf = <F extends Nested & Pick<TemplateField, "quien_llena">>(fields: F[], field: F): string => {
  const shown = fields.filter((item) => item.quien_llena !== "institucional")
  const counts: number[] = []
  for (let index = 0; index <= shown.indexOf(field); index++) {
    const depth = nestingOf(shown, index)
    counts.splice(depth + 1)
    counts[depth] = (counts[depth] ?? 0) + 1
  }
  return counts.join(".")
}

export const movedBlock = <F extends Nested>(fields: F[], index: number, direction: -1 | 1): F[] | null => {
  const parent = nestedIn(fields, index)
  const start = direction === 1 ? index : fields.findLastIndex((_, place) => place < index && blockEnd(fields, place) === index && nestedIn(fields, place) === parent)
  const middle = direction === 1 ? blockEnd(fields, index) : index
  if (start < 0 || !fields[middle] || nestedIn(fields, middle) !== parent) return null
  const end = blockEnd(fields, middle)
  return [...fields.slice(0, start), ...fields.slice(middle, end), ...fields.slice(start, middle), ...fields.slice(end)]
}

export const shownBy = <F extends Nested>(fields: F[], id: string): F[] => {
  const field = fields.find((item) => item.id === id)
  return field ? fields.filter((item) => isUnder(fields, item, field)) : []
}

export const responseOf = (field: Pick<TemplateField, "content">): string | null => responseIds([field.content])[0] ?? null

export const shownWith = <F extends Nested>(fields: F[], field: F, options: string[]): F[] => {
  const response = responseOf(field)
  return response ? fields.filter(({ show_if }) => show_if !== null && show_if !== undefined && runtimeRulesOf(show_if).some((rule) => rule.response === response && (rule.options ?? []).some((option) => options.includes(option)))) : []
}

export const withoutChoices = <F extends Nested>(field: F, response: string, dropped: string[]): F => {
  const condition = field.show_if
  if (!condition) return field
  const rules = runtimeRulesOf(condition)
  if (!rules.some((rule) => rule.response === response && (rule.options ?? []).some((option) => dropped.includes(option)))) return field
  const kept = rules.flatMap((rule) => {
    if (rule.response !== response || !(rule.options ?? []).some((option) => dropped.includes(option))) return [rule]
    const options = (rule.options ?? []).filter((option) => !dropped.includes(option))
    return options.length ? [{ ...rule, options }] : []
  })
  if (kept.length === 0) return { ...field, show_if: null }
  if (!condition.rules) return { ...field, show_if: { ...condition, options: kept[0]!.options ?? [] } }
  return { ...field, show_if: { ...condition, response: kept[0]!.response, options: kept[0]!.options ?? [], rules: kept } }
}
