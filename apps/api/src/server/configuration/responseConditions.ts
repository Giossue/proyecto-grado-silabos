import { runtimeHolds, runtimeOf, runtimeRulesOf, systemAnswers, type RuntimeCondition } from "@silabos/shared/lib/conditions"
import { isPhpArray, list, record, type PhpRecord } from "./phpValues"
import { INSTITUTIONAL, RESPONSE_NODE, unanswered } from "./templateRuntime"
import type { SyllabusTemplate } from "./templatePresentation"

export type Answers = Map<string, unknown>
export type ConditionResult = { hidden: Set<string>; answers: Answers }

const ATTR = "showIf"

function shape(raw: unknown): RuntimeCondition {
  const condition = record(raw)
  const rules = isPhpArray(condition.rules)
    ? Object.values(condition.rules).map((item) => {
        const rule = record(item)
        return { ...rule, options: isPhpArray(rule.options) ? Object.values(rule.options) : undefined }
      })
    : undefined
  const plain = {
    response: typeof condition.response === "string" ? condition.response : "",
    options: isPhpArray(condition.options) ? Object.values(condition.options) : [],
    ...(rules ? { union: condition.union, rules } : {}),
  }
  return runtimeOf(plain) ?? { response: "", options: [] }
}

const valueIn = (answers: Answers, id: string): unknown => {
  const value = answers.get(id) ?? null
  return isPhpArray(value) ? Object.values(value) : value
}

export function conditionHolds(raw: unknown, answers: Answers): boolean {
  return runtimeHolds(shape(raw), (id) => valueIn(answers, id))
}

export function conditionShows(raw: unknown, answers: Answers): boolean {
  return !runtimeRulesOf(shape(raw)).some((rule) => answers.has(rule.response)) || conditionHolds(raw, answers)
}

export function responseVisible(attrs: unknown, answers: Answers): boolean {
  const condition = record(attrs)[ATTR]
  return !isPhpArray(condition) || conditionShows(condition, answers)
}

export function conditionResponses(node: unknown): PhpRecord[] {
  if (!isPhpArray(node)) return []
  const current = record(node)
  const found = current.type === RESPONSE_NODE && isPhpArray(current.attrs) ? [record(current.attrs)] : []
  return [...found, ...(isPhpArray(current.content) ? list(current.content).flatMap(conditionResponses) : [])]
}

export function evaluateConditions(fields: { key: string; document: unknown }[], fieldConditions: Record<string, PhpRecord>, data: Record<string, string>): { hidden: Set<string>; answers: Answers } {
  const hidden = new Set<string>()
  const answers: Answers = new Map(Object.entries(systemAnswers(data)))
  for (const field of fields) {
    const condition = fieldConditions[field.key]
    const shown = condition === undefined || condition === null || conditionShows(condition, answers)
    if (!shown) hidden.add(field.key)
    for (const attrs of conditionResponses(field.document)) {
      const id = attrs.id
      if (typeof id !== "string" || answers.has(id)) continue
      answers.set(id, shown && responseVisible(attrs, answers) ? (attrs.value ?? null) : null)
    }
  }
  return { hidden, answers }
}

export function syllabusConditions(
  template: SyllabusTemplate,
  fieldConditions: Record<string, PhpRecord>,
  values: Map<string, unknown>,
  templates: Record<string, unknown>,
  data: Record<string, string>,
): ConditionResult {
  const ids = new Map<string, string>()
  const fields = template.sections.flatMap((section) =>
    section.blocks.flatMap((block) =>
      block.fields.map((field) => {
        ids.set(field.key, field.id)
        const document = field.responsible === INSTITUTIONAL ? field.content : values.has(field.id) ? values.get(field.id) : (templates[field.id] ?? field.content)
        return { key: field.key, document }
      }),
    ),
  )
  const result = evaluateConditions(fields, fieldConditions, data)
  return { hidden: new Set([...result.hidden].flatMap((key) => (ids.has(key) ? [ids.get(key)!] : []))), answers: result.answers }
}

export function clearHidden(document: unknown, answers: Answers, optional = false): unknown {
  if (!isPhpArray(document) || Array.isArray(document)) return document
  let node = record(document)
  const attrs = node.attrs
  if (node.type === RESPONSE_NODE && isPhpArray(attrs) && isPhpArray(record(attrs)[ATTR]) && !conditionShows(record(attrs)[ATTR], answers)) {
    node = unanswered(node)
    if (optional) node = { ...node, attrs: { ...record(node.attrs), required: false } }
  }
  if (isPhpArray(node.content)) node = { ...node, content: list(node.content).map((child) => clearHidden(child, answers, optional)) }
  return node
}

export function shownResponses(document: unknown, answers: Answers): PhpRecord {
  const shown = conditionResponses(document).filter((attrs) => responseVisible(attrs, answers))
  return { type: "doc", content: [{ type: "paragraph", content: shown.map((attrs) => ({ type: RESPONSE_NODE, attrs })) }] }
}

export const USED_OPTION_REMOVED =
  "No puede quitar una opción que la plantilla usa para mostrar u ocultar otra parte del sílabo. Consérvela o solicite a Administración el cambio de esa condición."

export const USED_RESPONSE_REMOVED =
  "No puede quitar una respuesta que la plantilla usa para mostrar u ocultar otra parte del sílabo. Consérvela o solicite a Administración el cambio de esa condición."

export function keepsUsedResponses(template: unknown, document: unknown, used: Map<string, string[]>): boolean {
  const kept = new Set(conditionResponses(document).map((attrs) => attrs.id))
  return conditionResponses(template).every((attrs) => typeof attrs.id !== "string" || !used.has(attrs.id) || kept.has(attrs.id))
}

export function usedOptions(fieldConditions: Record<string, PhpRecord>, documents: unknown[]): Map<string, string[]> {
  const conditions: RuntimeCondition[] = Object.values(fieldConditions).map(shape)
  for (const document of documents) {
    for (const attrs of conditionResponses(document)) {
      if (isPhpArray(attrs[ATTR])) conditions.push(shape(attrs[ATTR]))
    }
  }
  const used = new Map<string, string[]>()
  for (const rule of conditions.flatMap(runtimeRulesOf)) used.set(rule.response, [...new Set([...(used.get(rule.response) ?? []), ...(rule.options ?? [])])])
  return used
}

export function keepsUsedOptions(document: unknown, used: Map<string, string[]>): boolean {
  for (const attrs of conditionResponses(document)) {
    const id = attrs.id
    if (typeof id !== "string" || !used.has(id)) continue
    const kept = list(isPhpArray(attrs.options) ? attrs.options : []).map((option) => String(record(option).const ?? ""))
    if ((used.get(id) ?? []).some((option) => !kept.includes(option))) return false
  }
  return true
}
