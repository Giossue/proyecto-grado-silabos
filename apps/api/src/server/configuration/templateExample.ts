import { answerDocuments } from "@silabos/shared/lib/formDocuments"
import { DATE_KIND, FREE_TEXT_KIND, LIST_KIND, NUMBER_KIND, responseAttrs, responseScale, SCALE_KIND, TIME_KIND, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { cellName, isMark, marksWith, repeatOf, responseId, tableResponses } from "@silabos/shared/lib/responseTable"
import { ruleText, type DataNames } from "@silabos/shared/lib/sheetNotices"
import { decidedForm, systemRule } from "@silabos/shared/lib/systemRules"
import { acceptedAnswers, textDocument, type TemplateAnswers } from "@silabos/shared/lib/templateAnswers"
import { JOINED, joinId } from "@silabos/shared/lib/tableJoins"
import { RESPONSE_NODE, type DocumentNode } from "@silabos/shared/lib/templateDocument"
import { takesOptions } from "@silabos/shared/lib/conditions"
import { formQuestions, questionCondition, type FormQuestion, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { resolvedSections } from "../documents/syllabusSnapshot"
import { formTemplate } from "./formTemplate"
import type { PhpRecord } from "./phpValues"
import { phpString } from "./phpValues"
import { variableCatalog, type SyllabusTemplate } from "./templatePresentation"

export type ExampleOption = { valor: string; etiqueta: string }
export type ExampleCase = { clave: string; nombre: string; opciones: ExampleOption[]; por_omision: string }
export type ExampleChoices = Record<string, string>

const ROW_COPIES = 3
const TABLE_COPIES = 2
const LIST_ENTRIES = 3
const EXAMPLE_DATE = "2026-03-16"
const EXAMPLE_TIME = "08:00"
const EXAMPLE_NUMBER = 10

const optionsOf = (question: FormQuestion): string[] =>
  question.tipo === "opciones" || question.tipo === "casillas" || question.tipo === "desplegable" ? question.ajustes.opciones.filter((option) => option !== "") : []

export const exampleNames = (template: SyllabusTemplate): DataNames =>
  Object.fromEntries(variableCatalog(template.definition).map(({ key, label }): [string, string] => [key, phpString(label) || key]))

export function exampleCases(form: TemplateForm, names: DataNames): ExampleCase[] {
  const questions = formQuestions(form).map(({ question }) => question)
  const origins = new Set(questions.flatMap((question) => (questionCondition(question)?.reglas ?? []).filter((rule) => takesOptions(rule.prueba)).map((rule) => rule.pregunta)))
  return questions
    .filter((question) => origins.has(question.clave) && optionsOf(question).length > 0)
    .map((question) => {
      const rule = systemRule(question)
      const options = optionsOf(question)
      return {
        clave: question.clave,
        nombre: question.nombre,
        opciones: options.map((valor, index) => ({ valor, etiqueta: rule === null ? valor : ruleText(rule, names, index === 0) })),
        por_omision: options[0]!,
      }
    })
}

export const pickedOptions = (cases: ExampleCase[], choices: ExampleChoices): ExampleChoices =>
  Object.fromEntries(
    cases.map(({ clave, opciones, por_omision }) => {
      const chosen = Object.hasOwn(choices, clave) ? choices[clave]! : por_omision
      return [clave, opciones.some(({ valor }) => valor === chosen) ? chosen : por_omision]
    }),
  )

const numberIn = (low: number | undefined, high: number | undefined, wanted: number): number => Math.max(low ?? -Infinity, Math.min(high ?? Infinity, wanted))

const entries = (count: number): string[] => Array.from({ length: count }, (_, index) => `Elemento de ejemplo ${index + 1}`)

type Cell = { attrs: ResponseAttrs; label: string; copy: number | null }

function cellExample({ attrs, label, copy }: Cell): unknown {
  const own = copy === null ? "" : ` ${copy + 1}`
  switch (attrs.kind) {
    case FREE_TEXT_KIND:
      return `${label === "" ? "Texto" : label} de ejemplo${own}`
    case "una":
      return attrs.options[0]?.const ?? null
    case "varias":
      return attrs.options.length === 0 ? null : attrs.options.slice(0, 2).map((option) => option.const)
    case SCALE_KIND: {
      const { min, max } = responseScale(attrs)
      return Math.min(max, min + Math.ceil((max - min) / 2))
    }
    case DATE_KIND:
      return EXAMPLE_DATE
    case TIME_KIND:
      return EXAMPLE_TIME
    case NUMBER_KIND:
      return ((copy ?? 0) + 1) * 2
    case LIST_KIND:
      return entries(numberIn(attrs.minEntries ?? undefined, attrs.maxEntries ?? undefined, LIST_ENTRIES))
    default:
      return null
  }
}

type Walk = { grid: DocumentNode; row: DocumentNode | null; copy: number | null }

function cellsOf(node: DocumentNode, walk: Walk): Record<string, unknown> {
  const inside = node.type === "tableRow" ? { ...walk, row: node } : walk
  return Object.assign({}, ...(node.content ?? []).map((child) => answersOf(child, inside)))
}

function answersOf(node: DocumentNode, walk: Walk): Record<string, unknown> {
  const repeat = repeatOf(node)
  if (repeat) {
    const copies = node.type === "table" ? TABLE_COPIES : ROW_COPIES
    return { [repeat.id]: Array.from({ length: copies }, (_, copy) => joined(node, copy, cellsOf(node, { ...walk, row: node.type === "tableRow" ? node : walk.row, copy }))) }
  }
  if (node.type !== RESPONSE_NODE) return cellsOf(node, walk)
  const id = responseId(node)
  if (id === "") return {}
  const attrs = responseAttrs(node)
  if (isMark(node) && walk.row !== null && marksWith(walk.row, id)[0] !== id) return {}
  const value = cellExample({ attrs, label: cellName(walk.grid, id), copy: walk.copy })
  return value === null ? {} : { [id]: value }
}

function joined(node: DocumentNode, copy: number, answers: Record<string, unknown>): Record<string, unknown> {
  if (node.type !== "tableRow" || copy !== 1) return answers
  const ids = (node.content ?? []).map(joinId).filter((id) => id !== "" && Object.hasOwn(answers, id))
  if (ids.length === 0) return answers
  const rest = Object.fromEntries(Object.entries(answers).filter(([id]) => !ids.includes(id)))
  return { ...rest, [JOINED]: ids }
}

export const exampleTable = (grid: DocumentNode): Record<string, unknown> => (tableResponses(grid).length === 0 ? {} : answersOf(grid, { grid, row: null, copy: null }))

function exampleAnswer(question: FormQuestion, picked: string | undefined): unknown {
  const name = question.nombre
  switch (question.tipo) {
    case "corta":
      return `Ejemplo de ${name}`
    case "parrafo":
      return textDocument(`Texto de ejemplo para «${name}». Aquí el docente desarrolla su respuesta con sus propias palabras.`)
    case "lista":
      return entries(numberIn(question.ajustes?.minimo, question.ajustes?.maximo, LIST_ENTRIES))
    case "opciones":
    case "desplegable":
      return picked ?? optionsOf(question)[0]
    case "casillas":
      return picked === undefined ? optionsOf(question).slice(0, 2) : [picked]
    case "numero":
      return numberIn(question.ajustes?.minimo, question.ajustes?.maximo, EXAMPLE_NUMBER)
    case "escala": {
      const { desde, hasta } = question.ajustes
      return Math.min(hasta, desde + Math.ceil((hasta - desde) / 2))
    }
    case "fecha":
      return EXAMPLE_DATE
    case "hora":
      return EXAMPLE_TIME
    case "tabla":
      return exampleTable(question.ajustes.cuadricula)
  }
}

export function exampleAnswers(form: TemplateForm, picked: ExampleChoices): TemplateAnswers {
  return Object.fromEntries(formQuestions(form).flatMap(({ question }) => [[question.clave, exampleAnswer(question, picked[question.clave])] as const]))
}

export function exampleVariables(template: SyllabusTemplate): Record<string, string> {
  const definition = template.definition
  return Object.fromEntries(
    variableCatalog(definition).map(({ key, label, sample }): [string, string] => {
      const variable = definition.variables[key] ?? {}
      const given = [variable.sample, variable.equals].some((value) => value !== undefined && value !== null) || phpString(variable.source).startsWith("signature.")
      return [key, given ? sample : `[${phpString(label) || key}]`]
    }),
  )
}

export function exampleSnapshot(template: SyllabusTemplate, form: TemplateForm, choices: ExampleChoices): PhpRecord {
  const picked = pickedOptions(exampleCases(form, exampleNames(template)), choices)
  const decided = Object.fromEntries(
    formQuestions(form).flatMap(({ question }) => {
      const rule = systemRule(question)
      const first = optionsOf(question)[0]
      return rule === null ? [] : [[question.clave, (picked[question.clave] ?? first) === first] as const]
    }),
  )
  const variables = exampleVariables(template)
  const answers = acceptedAnswers(form, exampleAnswers(form, picked))
  const shown = formTemplate(template, decidedForm(form, decided))
  return { sections: resolvedSections(shown, answerDocuments(form, answers), variables), form, answers, template_variables: variables }
}
