import { formQuestions, type FormQuestion, type SystemRule, type TemplateForm } from "../schemas/templateForm"
import { CONDITION_TEST_LABELS, takesOptions, takesValue, type ConditionRule } from "./conditions"
import { cellKinds, type SheetKind } from "./sheetTable"
import { numberOf, systemRule } from "./systemRules"
import type { DocumentNode } from "./templateDocument"

export type SheetNotice = { clave: string; texto: string }
export type DataNames = Record<string, string>
export type TableNotes = { before: SheetNotice[]; after: SheetNotice[] }
export type TableGridsOf = Record<string, DocumentNode>

export const KIND_GLYPHS: Partial<Record<SheetKind, string>> = { repite: "↻", suma: "Σ" }

const NOTICE = "aviso:"

export const isNotice = (clave: string): boolean => clave.startsWith(NOTICE)

const lowered = (text: string): string => text.charAt(0).toLocaleLowerCase("es") + text.slice(1)

export const ruleText = ({ dato, regla, valor = "" }: SystemRule, names: DataNames, holds: boolean): string => {
  const name = lowered(names[dato] ?? dato)
  const zero = numberOf(valor) === 0
  const positive = regla === "igual" ? !holds : holds
  if (regla === "existe" || (zero && regla !== "menor")) return `Si ${positive ? "" : "no "}hay ${name}`
  if (regla === "igual" || regla === "diferente") return `Si ${name} ${holds === (regla === "igual") ? "" : "no "}es ${valor}`
  return `Si ${name} ${holds ? "" : "no "}es ${regla} que ${valor}`
}

const quoted = (texts: string[]): string => texts.map((text) => `«${text}»`).join(" o ")

const ruleSentence = (rule: ConditionRule, questions: Map<string, FormQuestion>): string => {
  const name = questions.get(rule.pregunta)?.nombre ?? rule.pregunta
  const what = takesOptions(rule.prueba) ? quoted(rule.opciones ?? []) : takesValue(rule.prueba) ? `«${rule.valor ?? ""}»` : ""
  return `«${name}» ${CONDITION_TEST_LABELS[rule.prueba]}${what ? ` ${what}` : ""}`
}

const noticeOf = (question: FormQuestion, questions: Map<string, FormQuestion>, names: DataNames): SheetNotice | null => {
  const { clave, mostrar_si: condition } = question
  if (question.condiciones !== undefined) return { clave: `formulario:${NOTICE}${clave}`, texto: `Si ${question.condiciones.reglas.map((rule) => ruleSentence(rule, questions)).join(question.condiciones.union === "o" ? " o " : " y ")}` }
  const source = questions.get(condition?.pregunta ?? "")
  if (condition === undefined || source === undefined) return null
  const rule = systemRule(source)
  if (rule === null) return { clave: `formulario:${NOTICE}${clave}`, texto: `Si «${source.nombre}» es ${quoted(condition.opciones)}` }
  const options = source.tipo === "opciones" ? source.ajustes.opciones : []
  const shown = options.map((option) => condition.opciones.includes(option))
  return shown[0] === shown[1] ? null : { clave: `sistema:${NOTICE}${clave}`, texto: ruleText(rule, names, shown[0] === true) }
}

export const tableNotices = (form: TemplateForm, names: DataNames): Map<string, SheetNotice> => {
  const questions = new Map(formQuestions(form).map(({ question }) => [question.clave, question]))
  return new Map(
    [...questions.values()].flatMap((question) => {
      const notice = question.tipo === "tabla" ? noticeOf(question, questions, names) : null
      return notice === null ? [] : [[question.clave, notice] as const]
    }),
  )
}

const LEGEND: Partial<Record<SheetKind, string>> = {
  repite: `${KIND_GLYPHS.repite} fila que se repite por cada una que escriba el docente`,
  suma: `${KIND_GLYPHS.suma} se calcula solo`,
}

const legendOf = (question: FormQuestion, grid: DocumentNode | undefined): SheetNotice | null => {
  if (grid === undefined) return null
  const present = new Set(Object.values(cellKinds(question.clave, grid)))
  const parts = (Object.keys(LEGEND) as SheetKind[]).filter((kind) => present.has(kind)).map((kind) => LEGEND[kind]!)
  return parts.length === 0 ? null : { clave: `formulario:${NOTICE}filas:${question.clave}`, texto: parts.join(" · ") }
}

export const tableNotes = (form: TemplateForm, names: DataNames, grids: TableGridsOf = {}): Map<string, TableNotes> => {
  const questions = new Map(formQuestions(form).map(({ question }) => [question.clave, question]))
  const conditions = tableNotices(form, names)
  return new Map(
    [...questions.values()].flatMap((question) => {
      if (question.tipo !== "tabla") return []
      const condition = conditions.get(question.clave)
      const legend = legendOf(question, grids[question.clave] ?? question.ajustes.cuadricula)
      const before = [...(condition ? [condition] : []), ...(legend ? [legend] : [])]
      const after = condition ? [{ clave: `${condition.clave.slice(0, condition.clave.indexOf(":") + 1)}${NOTICE}fin:${question.clave}`, texto: `Fin del bloque: ${condition.texto}` }] : []
      return before.length + after.length === 0 ? [] : [[question.clave, { before, after }] as const]
    }),
  )
}
