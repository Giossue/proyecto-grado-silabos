import { formQuestions, type FormQuestion, type SystemRule, type TemplateForm } from "../schemas/templateForm"
import { numberOf, systemRule } from "./systemRules"

export type SheetNotice = { clave: string; texto: string }
export type DataNames = Record<string, string>

const NOTICE = "aviso:"

export const isNotice = (clave: string): boolean => clave.startsWith(NOTICE)

const lowered = (text: string): string => text.charAt(0).toLocaleLowerCase("es") + text.slice(1)

const ruleText = ({ dato, regla, valor = "" }: SystemRule, names: DataNames, holds: boolean): string => {
  const name = lowered(names[dato] ?? dato)
  const zero = numberOf(valor) === 0
  const positive = regla === "igual" ? !holds : holds
  if (regla === "existe" || (zero && regla !== "menor")) return `Si ${positive ? "" : "no "}hay ${name}`
  if (regla === "igual" || regla === "diferente") return `Si ${name} ${holds === (regla === "igual") ? "" : "no "}es ${valor}`
  return `Si ${name} ${holds ? "" : "no "}es ${regla} que ${valor}`
}

const quoted = (texts: string[]): string => texts.map((text) => `«${text}»`).join(" o ")

const noticeOf = ({ clave, mostrar_si: condition }: FormQuestion, source: FormQuestion | undefined, names: DataNames): SheetNotice | null => {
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
      const notice = question.tipo === "tabla" ? noticeOf(question, questions.get(question.mostrar_si?.pregunta ?? ""), names) : null
      return notice === null ? [] : [[question.clave, notice] as const]
    }),
  )
}
