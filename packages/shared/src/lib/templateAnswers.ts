import { z } from "zod"
import { formQuestions, templateDocumentSchema, type FormQuestion, type TemplateForm } from "../schemas/templateForm"
import { answerProblem, DATE_KIND, FREE_TEXT_KIND, LIST_KIND, numberRange, pendingCells, RESPONSE_TEXT_LENGTH, textAnswerProblem, responseAttrs, responseHasOptions, responseMany, TABLE_KIND, TIME_KIND, type ResponseAttrs } from "./responseKinds"
import { answeredCells, cellName, repeatedRows, repeatOf, responseId, tableAnswered, tableAnswers } from "./responseTable"
import { keptJoins } from "./tableJoins"
import { RESPONSE_NODE, type DocumentNode } from "./templateDocument"

export type TemplateAnswers = Record<string, unknown>
export type AnswerProblem = { clave: string; mensaje: string }

const nameOf = (item: FormQuestion) => item.nombre || item.clave
const labelOf = (item: FormQuestion) => `«${nameOf(item)}»`

const ownValue = (record: Record<string, unknown>, key: string): unknown => (Object.hasOwn(record, key) ? record[key] : undefined)

const optionsSchema = (opciones: string[], label: string, invalid: string) =>
  z.array(z.string(invalid), invalid).superRefine((values, context) => {
    if (values.length > opciones.length + 100) return context.addIssue({ code: "custom", message: invalid })
    values.forEach((value, index) => {
      if (values.indexOf(value) < index) context.addIssue({ code: "custom", path: [index], message: `La opción «${value}» está repetida en ${label}` })
      else if (!opciones.includes(value)) context.addIssue({ code: "custom", path: [index], message: `La opción «${value}» no está en ${label}` })
    })
  })

const cellFits = (cell: ResponseAttrs, value: unknown): boolean => {
  const keys = cell.options.map((option) => option.const)
  const chosen = Array.isArray(value) ? value : [value]
  if (value === null || value === undefined || value === "") return true
  if (responseHasOptions(cell.kind)) return Array.isArray(value) === responseMany(cell.kind) && chosen.every((item) => keys.includes(item as string))
  if (cell.kind === LIST_KIND) return Array.isArray(value) && value.every((item) => typeof item === "string")
  return (cell.kind !== FREE_TEXT_KIND || typeof value === "string") && answerProblem(cell.kind, value, cell) === null
}

const cellLabel = (item: FormQuestion & { tipo: "tabla" }, cell: ResponseAttrs): string => {
  const name = cellName(item.ajustes.cuadricula, cell.id ?? "")
  return name ? `«${nameOf(item)} › ${name}»` : labelOf(item)
}

const cellsSchema = (item: FormQuestion & { tipo: "tabla" }, invalid: string) =>
  z.record(z.string(), z.unknown(), invalid).superRefine((answers, context) => {
    for (const { response, answer } of answeredCells(item.ajustes.cuadricula, answers)) {
      const cell = responseAttrs(response)
      if (!cellFits(cell, answer)) context.addIssue({ code: "custom", path: [cell.id ?? ""], message: `La respuesta de ${cellLabel(item, cell)} no es válida` })
    }
  })

const valueSchema = (item: FormQuestion, label = labelOf(item)): z.ZodType => {
  const invalid = `La respuesta de ${label} no es válida`
  switch (item.tipo) {
    case "corta": {
      const rule = item.ajustes?.validacion
      const settings = { textRule: rule?.regla, textValue: rule?.valor, textMessage: rule?.mensaje }
      return z.string(invalid).refine((value) => value.length > RESPONSE_TEXT_LENGTH || textAnswerProblem(settings, value) === null, { error: (issue) => textAnswerProblem(settings, String(issue.input)) ?? invalid }).nullable().optional()
    }
    case "parrafo":
      return z.unknown().refine((value) => templateDocumentSchema.safeParse(value).success, invalid).nullable().optional()
    case "lista":
      return z.array(z.string(invalid), invalid).nullable().optional()
    case "desplegable":
      return z
        .string(invalid)
        .refine((value) => value === "" || item.ajustes.opciones.includes(value), { error: (issue) => `La opción «${String(issue.input)}» no está en ${label}` })
        .nullable()
        .optional()
    case "casillas":
      return optionsSchema(item.ajustes.opciones, label, invalid).nullable().optional()
    case "numero": {
      const { minimo, maximo, decimales = false } = item.ajustes ?? {}
      const range = numberRange(minimo, maximo)
      const expected = `Escriba en ${label} un número${decimales ? `${range}, con hasta 2 decimales` : ` entero${range}`}`
      const fits = (value: number): boolean => value >= (minimo ?? value) && value <= (maximo ?? value) && (decimales ? Number(value.toFixed(2)) === value : Number.isInteger(value))
      return z.number(expected).refine(fits, expected).nullable().optional()
    }
    case "escala": {
      const outOfScale = `Elija en ${label} un número${numberRange(item.ajustes.desde, item.ajustes.hasta)}`
      return z.int(outOfScale).min(item.ajustes.desde, outOfScale).max(item.ajustes.hasta, outOfScale).nullable().optional()
    }
    case "fecha":
      return z.string(`Elija en ${label} una fecha válida`).refine((value) => answerProblem(DATE_KIND, value) === null, `Elija en ${label} una fecha válida`).nullable().optional()
    case "hora":
      return z
        .string(`Escriba en ${label} una hora válida, de 00:00 a 23:59`)
        .refine((value) => answerProblem(TIME_KIND, value) === null, `Escriba en ${label} una hora válida, de 00:00 a 23:59`)
        .nullable()
        .optional()
    case "tabla":
      return cellsSchema(item, invalid).nullable().optional()
  }
}

export const answerSchemaFor = (question: FormQuestion): z.ZodType => valueSchema(question)

const blankParagraph = (node: DocumentNode) => node.type === "paragraph" && (node.content ?? []).every((child) => child.type === "text" && !child.text?.trim())

export const isEmptyAnswer = (question: FormQuestion, value: unknown): boolean => {
  if (value === undefined || value === null) return true
  if (typeof value === "string") return value.trim() === ""
  if (Array.isArray(value)) return value.length === 0
  if (question.tipo === "tabla") return !tableAnswered(value)
  if (question.tipo !== "parrafo" || typeof value !== "object") return false
  const doc = value as DocumentNode
  return doc.type === "doc" && (doc.content ?? []).every(blankParagraph)
}

export const textDocument = (text: string): DocumentNode => ({
  type: "doc",
  content: text.split("\n").map((line) => (line === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: line }] })),
})

const LINES = new Set(["paragraph", "heading"])
const inlineText = (node: DocumentNode): string => (node.type === "hardBreak" ? " " : (node.text ?? "") + (node.content ?? []).map(inlineText).join(""))
const linesOf = (node: DocumentNode): string[] => (LINES.has(node.type) ? [inlineText(node)] : (node.content ?? []).flatMap(linesOf))
const isDocument = (value: unknown): value is DocumentNode => typeof value === "object" && value !== null && (value as DocumentNode).type === "doc"

const textsOf = (answer: unknown): string[] => {
  if (isDocument(answer)) return linesOf(answer).map((line) => line.trim()).filter(Boolean)
  if (Array.isArray(answer)) return answer.filter((item): item is string => typeof item === "string" && item.trim() !== "")
  if (typeof answer === "number") return [String(answer).replace(".", ",")]
  return typeof answer === "string" && answer.trim() !== "" ? [answer] : []
}

/** Lo escrito, sin formato ni separadores: sirve para saber si una respuesta dice lo mismo con otra forma. */
export const answerText = (answer: unknown): string =>
  isDocument(answer) || typeof answer !== "object" || answer === null || Array.isArray(answer) ? textsOf(answer).join("").replace(/[\s,;]+/g, "") : JSON.stringify(answer)

const numberIn = (answer: unknown): unknown => {
  const text = typeof answer === "string" ? answer.trim().replace(",", ".") : ""
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : answer
}

/** Una respuesta con la forma de otro tipo de pregunta se pasa a la de esta, si lo escrito cabe. */
const fitted = (question: FormQuestion, answer: unknown): unknown => {
  switch (question.tipo) {
    case "parrafo":
      return isDocument(answer) || typeof answer === "object" && answer !== null && !Array.isArray(answer) ? answer : textsOf(answer).length > 0 ? textDocument(textsOf(answer).join("\n")) : answer
    case "corta":
      return isDocument(answer) ? textsOf(answer).join(" ").slice(0, RESPONSE_TEXT_LENGTH) : Array.isArray(answer) || typeof answer === "number" ? textsOf(answer).join(", ").slice(0, RESPONSE_TEXT_LENGTH) : answer
    case "lista":
      return isDocument(answer) || typeof answer === "string" ? textsOf(answer).flatMap((text) => text.split("\n")).map((line) => line.trim()).filter(Boolean) : answer
    case "casillas": {
      const chosen = typeof answer === "string" ? [answer] : answer
      return Array.isArray(chosen) ? chosen.filter((option) => question.ajustes.opciones.includes(option as string)) : chosen
    }
    case "desplegable":
      return Array.isArray(answer) && answer.length === 1 ? answer[0] : answer
    case "numero":
    case "escala":
      return numberIn(answer)
    case "tabla":
      return answer !== null && typeof answer === "object" && !Array.isArray(answer) ? knownCells(question.ajustes.cuadricula, tableAnswers(answer), fittingCell) : answer
    default:
      return answer
  }
}

type CellKept = (response: DocumentNode, answer: unknown) => boolean

const anyCell: CellKept = () => true

const fittingCell: CellKept = (response, answer) => cellFits(responseAttrs(response), answer)

const ownCells = (node: DocumentNode, answers: unknown, kept: CellKept): Record<string, unknown> => {
  const held = tableAnswers(answers)
  return Object.assign({}, ...(node.content ?? []).map((child) => knownCells(child, held, kept)))
}

const knownCells = (node: DocumentNode, held: Record<string, unknown>, kept: CellKept): Record<string, unknown> => {
  const repeat = repeatOf(node)
  if (repeat) return Object.hasOwn(held, repeat.id) ? { [repeat.id]: repeatedRows(held, repeat.id).map((row) => ({ ...ownCells(node, row, kept), ...keptJoins(node, row) })) } : {}
  const id = node.type === RESPONSE_NODE ? responseId(node) : ""
  if (id) return Object.hasOwn(held, id) && kept(node, held[id]) ? { [id]: held[id] } : {}
  return ownCells(node, held, kept)
}

export const ownAnswer = (question: FormQuestion, answer: unknown): unknown => (question.tipo === "tabla" ? knownCells(question.ajustes.cuadricula, tableAnswers(answer), anyCell) : answer)

export const acceptedAnswers = (form: TemplateForm, answers: TemplateAnswers): TemplateAnswers =>
  Object.fromEntries(
    formQuestions(form).flatMap(({ question }) => {
      const answer = fitted(question, ownValue(answers, question.clave))
      return isEmptyAnswer(question, answer) || !answerSchemaFor(question).safeParse(answer).success ? [] : [[question.clave, answer]]
    }),
  )

const countProblems = (count: number, low: number | undefined, high: number | undefined, [one, many]: [string, string], label: string): string[] => {
  const noun = (amount: number) => `${amount} ${amount === 1 ? one : many}`
  if (low !== undefined && count < low) return [`Agregue al menos ${noun(low)} en ${label}`]
  return high !== undefined && count > high ? [`Deje como máximo ${noun(high)} en ${label}`] : []
}

const completeProblems = (question: FormQuestion, value: unknown): string[] => {
  const label = labelOf(question)
  if (isEmptyAnswer(question, value)) return question.obligatoria ? [`Falta responder ${label}`] : []
  if (question.tipo === "lista") return countProblems((value as string[]).length, question.ajustes?.minimo, question.ajustes?.maximo, ["elemento", "elementos"], label)
  if (question.tipo !== "tabla") return []
  const attrs = responseAttrs({ type: RESPONSE_NODE, attrs: { kind: TABLE_KIND, options: [], value: value as never, table: question.ajustes.cuadricula as never, required: question.obligatoria } })
  return pendingCells(attrs).map((cell) => `Falta responder ${cellLabel(question, cell)}`)
}

export const validateAnswers = (form: TemplateForm, answers: TemplateAnswers, { complete }: { complete: boolean }): { problems: AnswerProblem[] } => {
  const problems: AnswerProblem[] = []
  const add = (clave: string, mensaje: string) => {
    if (!problems.some((problem) => problem.clave === clave && problem.mensaje === mensaje)) problems.push({ clave, mensaje })
  }
  for (const { question } of formQuestions(form)) {
    const value = ownValue(answers, question.clave)
    const result = answerSchemaFor(question).safeParse(value)
    if (!result.success) result.error.issues.forEach((issue) => add(question.clave, issue.message))
    else if (complete) completeProblems(question, value).forEach((mensaje) => add(question.clave, mensaje))
  }
  return { problems }
}
