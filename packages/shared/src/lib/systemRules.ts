import { formQuestions, type FormQuestion, type SystemRule, type TemplateForm } from "../schemas/templateForm"
import { tableResponses } from "./responseTable"

export const numberOf = (text: string): number | null => {
  const written = text.trim().replace(",", ".")
  return written === "" || Number.isNaN(Number(written)) ? null : Number(written)
}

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

type Outcome = { option: string; condition: FormQuestion["mostrar_si"] }

export const syllabusForm = (form: TemplateForm, data: Record<string, string>): TemplateForm => {
  if (!formQuestions(form).some(({ question }) => systemRule(question) !== null)) return form
  const answered = new Map<string, Outcome>()
  const hidden = new Set<string>()

  const shown = (question: FormQuestion): FormQuestion[] => {
    const condition = question.mostrar_si
    const outcome = condition && answered.get(condition.pregunta)
    if (condition && (hidden.has(condition.pregunta) || (outcome && !condition.opciones.includes(outcome.option)))) {
      hidden.add(question.clave)
      return []
    }
    const { mostrar_si: _asked, ...rest } = question
    void _asked
    const kept = (outcome ? { ...rest, ...(outcome.condition ? { mostrar_si: outcome.condition } : {}) } : question) as FormQuestion
    const rule = systemRule(kept)
    if (rule === null || kept.tipo !== "opciones") return [kept]
    answered.set(kept.clave, { option: kept.ajustes.opciones[ruleHolds(rule, data) ? 0 : 1] ?? "", condition: kept.mostrar_si })
    return []
  }

  const secciones = form.secciones.map((section) => ({ ...section, preguntas: section.preguntas.flatMap(shown) }))
  return { secciones: secciones.filter((section, index) => section.preguntas.length > 0 || form.secciones[index]!.preguntas.length === 0) }
}
