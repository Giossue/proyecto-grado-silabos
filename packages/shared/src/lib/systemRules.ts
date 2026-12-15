import { formQuestions, questionCondition, type FormQuestion, type SystemRule, type TemplateForm } from "../schemas/templateForm"
import { asSimple, ruleHolds as conditionRuleHolds, type Condition, type ConditionRule } from "./conditions"
import { tableResponses } from "./responseTable"

export const numberOf = (text: string): number | null => {
  const written = text.trim().replace(",", ".")
  return written === "" || Number.isNaN(Number(written)) ? null : Number(written)
}

export const SYSTEM_RULE_LABELS: Record<SystemRule["regla"], string> = {
  existe: "existe",
  diferente: "es diferente de",
  igual: "es igual a",
  mayor: "es mayor que",
  menor: "es menor que",
}

export const comparesNumbers = (regla: SystemRule["regla"]): boolean => regla === "mayor" || regla === "menor"

const sameText = (left: string, right: string): boolean => left.trim().toLocaleLowerCase("es") === right.trim().toLocaleLowerCase("es")

export const ruleHolds = ({ dato, regla, valor = "" }: SystemRule, data: Record<string, string>): boolean => {
  const held = data[dato] ?? ""
  const other = numberOf(valor)
  const number = numberOf(held) ?? (held.trim() === "" && other !== null ? 0 : null)
  const same = number !== null && other !== null ? number === other : sameText(held, valor)
  switch (regla) {
    case "existe":
      return held.trim() !== "" && numberOf(held) !== 0
    case "igual":
      return same
    case "diferente":
      return !same
    case "mayor":
      return number !== null && other !== null && number > other
    case "menor":
      return number !== null && other !== null && number < other
  }
}

export const systemRule = (question: FormQuestion): SystemRule | null => (question.tipo === "opciones" ? (question.ajustes.segun ?? null) : null)

export const isFixedTable = (question: FormQuestion): boolean => question.tipo === "tabla" && tableResponses(question.ajustes.cuadricula).length === 0

type Outcome = { option: string; condition: Condition | null }

type Decide = (question: FormQuestion, rule: SystemRule) => boolean | null

export const withCondition = (question: FormQuestion, condition: Condition | null): FormQuestion => {
  const { mostrar_si: _simple, condiciones: _rich, ...rest } = question
  void [_simple, _rich]
  if (condition === null) return rest as FormQuestion
  const simple = asSimple(condition)
  return (simple ? { ...rest, mostrar_si: simple } : { ...rest, condiciones: { union: condition.union, reglas: condition.reglas } }) as FormQuestion
}

type Decided = { shown: boolean | null; rest: Condition | null; used: string[] }

/** Applies what the system already decided to a condition: rules about a decided question are settled, the others stay. */
const settle = (condition: Condition, answered: Map<string, Outcome>, hidden: Set<string>): Decided => {
  const used: string[] = []
  const open: ConditionRule[] = []
  const results: boolean[] = []
  for (const rule of condition.reglas) {
    const outcome = answered.get(rule.pregunta)
    if (hidden.has(rule.pregunta)) results.push(false)
    else if (outcome) {
      used.push(rule.pregunta)
      results.push(conditionRuleHolds(rule, outcome.option))
    } else open.push(rule)
  }
  if (condition.union === "o") {
    if (results.some(Boolean)) return { shown: true, rest: null, used }
    return open.length === 0 ? { shown: false, rest: null, used } : { shown: null, rest: { union: "o", reglas: open }, used }
  }
  if (results.some((result) => !result)) return { shown: false, rest: null, used }
  return open.length === 0 ? { shown: true, rest: null, used } : { shown: null, rest: { union: "y", reglas: open }, used }
}

const bothWays = (left: Condition | null, right: Condition | null): Condition | null => {
  if (left === null) return right
  if (right === null) return left
  const flat = (condition: Condition): boolean => condition.union === "y" || condition.reglas.length === 1
  return flat(left) && flat(right) ? { union: "y", reglas: [...left.reglas, ...right.reglas] } : left
}

const answeredForm = (form: TemplateForm, decide: Decide): TemplateForm => {
  const answered = new Map<string, Outcome>()
  const hidden = new Set<string>()

  const shown = (question: FormQuestion): FormQuestion[] => {
    const own = questionCondition(question)
    const settled = own === null ? null : settle(own, answered, hidden)
    if (settled?.shown === false) {
      hidden.add(question.clave)
      return []
    }
    const inherited = settled === null ? null : settled.used.reduce<Condition | null>((all, pregunta) => bothWays(all, answered.get(pregunta)?.condition ?? null), null)
    const kept = settled === null || settled.used.length === 0 ? question : withCondition(question, bothWays(settled.rest, inherited))
    const rule = systemRule(kept)
    const holds = rule === null ? null : decide(kept, rule)
    if (holds === null || kept.tipo !== "opciones") return [kept]
    answered.set(kept.clave, { option: kept.ajustes.opciones[holds ? 0 : 1] ?? "", condition: questionCondition(kept) })
    return []
  }

  const secciones = form.secciones.map((section) => ({ ...section, preguntas: section.preguntas.flatMap(shown) }))
  return { secciones: secciones.filter((section, index) => section.preguntas.length > 0 || form.secciones[index]!.preguntas.length === 0) }
}

export const syllabusForm = (form: TemplateForm, data: Record<string, string>): TemplateForm =>
  formQuestions(form).some(({ question }) => systemRule(question) !== null) ? answeredForm(form, (_, rule) => ruleHolds(rule, data)) : form

export const decidedForm = (form: TemplateForm, decided: Record<string, boolean>): TemplateForm => answeredForm(form, (question) => decided[question.clave] ?? null)
