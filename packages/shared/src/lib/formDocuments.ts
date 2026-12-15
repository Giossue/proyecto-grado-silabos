import { formQuestions, formQuestionSchema, questionCondition, type FormQuestion, type TemplateForm } from "../schemas/templateForm"
import { toRuntime, type RuntimeCondition } from "./conditions"
import {
  DATE_KIND,
  emptyResponse,
  FREE_TEXT_KIND,
  LIST_KIND,
  NUMBER_KIND,
  RESPONSE_NODE,
  responseAttrs,
  responseRequired,
  responseScale,
  SCALE_KIND,
  TABLE_KIND,
  TIME_KIND,
  type ResponseAttrs,
  type ResponseOption,
  type ResponseSettings,
} from "./responseKinds"
import { acceptedAnswers, answerSchemaFor, isEmptyAnswer, textDocument, type TemplateAnswers } from "./templateAnswers"
import { nodesOfType, type DocumentNode } from "./templateDocument"

const CHOICE_KIND = "una"
const CHOICES_KIND = "varias"
const CHOICE_TYPES = new Set(["opciones", "desplegable", "casillas"])
const SOURCE_TYPES = new Set(["corta", "numero", "escala"])
const NUMBER_TYPES = new Set(["numero", "escala"])
const TEXT_TYPES = new Set(["corta", "fecha", "hora"])

type QuestionResponse = { kind: string; settings?: ResponseSettings; options?: string[] }

const responseOf = (question: FormQuestion): QuestionResponse | null => {
  switch (question.tipo) {
    case "parrafo":
      return question.obligatoria ? null : { kind: FREE_TEXT_KIND, settings: { format: true } }
    case "corta":
      return { kind: FREE_TEXT_KIND, settings: { singleLine: true, textRule: question.ajustes?.validacion?.regla, textValue: question.ajustes?.validacion?.valor, textMessage: question.ajustes?.validacion?.mensaje } }
    case "lista":
      return { kind: LIST_KIND, settings: { minEntries: question.ajustes?.minimo, maxEntries: question.ajustes?.maximo } }
    case "opciones":
      return { kind: CHOICE_KIND, options: question.ajustes.opciones }
    case "desplegable":
      return { kind: CHOICE_KIND, settings: { display: "desplegable" }, options: question.ajustes.opciones }
    case "casillas":
      return { kind: CHOICES_KIND, options: question.ajustes.opciones }
    case "numero":
      return { kind: NUMBER_KIND, settings: { decimals: question.ajustes?.decimales } }
    case "escala":
      return { kind: SCALE_KIND, settings: { scaleMin: question.ajustes.desde, scaleMax: question.ajustes.hasta, minLabel: question.ajustes.etiqueta_desde, maxLabel: question.ajustes.etiqueta_hasta } }
    case "fecha":
      return { kind: DATE_KIND }
    case "hora":
      return { kind: TIME_KIND }
    case "tabla":
      return { kind: TABLE_KIND, settings: { table: question.ajustes.cuadricula } }
  }
}

const ID_LENGTH = 41
const NO_QUESTIONS: ReadonlySet<string> = new Set()

export const responseKey = (clave: string): string => clave.slice(0, ID_LENGTH)

const inlineDocument = (node: DocumentNode): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [node] }] })

/** The questions some other question looks at: they carry the id their answer is known by, even when they are not a choice. */
export const referencedQuestions = (form: TemplateForm): ReadonlySet<string> =>
  new Set(formQuestions(form).flatMap(({ question }) => questionCondition(question)?.reglas.map((rule) => rule.pregunta) ?? []))

export const questionDocument = (question: FormQuestion, referenced: ReadonlySet<string> = NO_QUESTIONS): DocumentNode => {
  const response = responseOf(question)
  if (response === null) return { type: "doc", content: [{ type: "paragraph" }] }
  const options = (response.options ?? []).map((option) => ({ const: option, title: option }))
  const logic = CHOICE_TYPES.has(question.tipo) || (SOURCE_TYPES.has(question.tipo) && referenced.has(question.clave)) ? { id: responseKey(question.clave) } : {}
  return inlineDocument(emptyResponse(response.kind, options, { ...response.settings, required: question.obligatoria }, logic))
}

const soleResponse = (document: DocumentNode): ResponseAttrs | null => {
  const blocks = document.content ?? []
  const inlines = blocks.flatMap((block) => block.content ?? [])
  if (blocks.length === 0 || blocks.some((block) => block.type !== "paragraph") || inlines.length !== 1 || inlines[0]!.type !== RESPONSE_NODE) return null
  return responseAttrs(inlines[0])
}

const answered = (node: DocumentNode, answer: unknown): DocumentNode =>
  node.type === RESPONSE_NODE ? { ...node, attrs: { ...node.attrs, value: answer as never } } : { ...node, content: (node.content ?? []).map((child) => answered(child, answer)) }

export const answerDocument = (question: FormQuestion, answer: unknown, referenced: ReadonlySet<string> = NO_QUESTIONS): DocumentNode => {
  if (isEmptyAnswer(question, answer)) return questionDocument(question, referenced)
  return question.tipo === "parrafo" ? (answer as DocumentNode) : answered(questionDocument(question, referenced), answer)
}

export const initialText = (question: FormQuestion): DocumentNode | null => {
  const text = question.tipo === "parrafo" ? question.ajustes?.texto_inicial : undefined
  return text === undefined || isEmptyAnswer(question, text) ? null : text
}

export const formConditions = (form: TemplateForm): Record<string, RuntimeCondition> =>
  Object.fromEntries(formQuestions(form).flatMap(({ question }) => {
    const condition = questionCondition(question)
    return condition === null ? [] : [[question.clave, toRuntime(condition, responseKey)]]
  }))

export const answerDocuments = (form: TemplateForm, answers: TemplateAnswers): Map<string, DocumentNode> => {
  const accepted = acceptedAnswers(form, answers)
  const referenced = referencedQuestions(form)
  return new Map(
    formQuestions(form).flatMap(({ question }) => {
      const document = Object.hasOwn(accepted, question.clave) ? answerDocument(question, accepted[question.clave], referenced) : initialText(question)
      return document === null ? [] : [[question.clave, document] as const]
    }),
  )
}

const tidy = (node: DocumentNode): DocumentNode => {
  const { attrs, marks, content, ...rest } = node
  return {
    ...rest,
    ...(attrs !== undefined && !Array.isArray(attrs) ? { attrs } : {}),
    ...(marks !== undefined ? { marks: marks.map(({ attrs: markAttrs, ...mark }) => (markAttrs !== undefined && !Array.isArray(markAttrs) ? { ...mark, attrs: markAttrs } : mark)) } : {}),
    ...(content !== undefined ? { content: content.map(tidy) } : {}),
  }
}

const hasText = (document: DocumentNode): boolean => nodesOfType(document, "text").some((node) => (node.text ?? "").trim() !== "")

const optionTitles = (options: ResponseOption[], value: unknown): unknown => {
  const title = (chosen: unknown) => options.find((option) => option.const === chosen)?.title
  if (!Array.isArray(value)) return title(value)
  return value.map(title).filter((chosen) => chosen !== undefined)
}

const numberOf = (value: unknown): unknown => (typeof value === "string" && value.trim() !== "" ? Number(value) : value)

const rawAnswer = (question: FormQuestion, document: DocumentNode): unknown => {
  const response = soleResponse(document)
  if (question.tipo === "parrafo") {
    if (response?.kind === FREE_TEXT_KIND) return typeof response.value === "string" ? textDocument(response.value) : undefined
    return hasText(document) ? tidy(document) : undefined
  }
  if (response === null) return undefined
  if (CHOICE_TYPES.has(question.tipo)) return optionTitles(response.options, response.value)
  if (NUMBER_TYPES.has(question.tipo)) return numberOf(response.value)
  if (question.tipo === "lista") return response.kind === LIST_KIND ? response.value : undefined
  if (question.tipo === "tabla") return response.kind === TABLE_KIND ? response.value : undefined
  return TEXT_TYPES.has(question.tipo) ? response.value : undefined
}

export const answerOf = (question: FormQuestion, document: DocumentNode | null): unknown => {
  if (document === null || typeof document !== "object" || Array.isArray(document)) return undefined
  const answer = rawAnswer(question, document)
  if (answer === undefined || isEmptyAnswer(question, answer)) return undefined
  return answerSchemaFor(question).safeParse(answer).success ? answer : undefined
}

const questionType = (attrs: ResponseAttrs): { tipo: string; ajustes?: Record<string, unknown> } | null => {
  const opciones = attrs.options.map((option) => option.title)
  const { min: desde, max: hasta, minLabel, maxLabel } = responseScale(attrs)
  switch (attrs.kind) {
    case FREE_TEXT_KIND:
      return attrs.singleLine === true
        ? { tipo: "corta", ...(attrs.textRule ? { ajustes: { validacion: { regla: attrs.textRule, ...(attrs.textValue ? { valor: attrs.textValue } : {}), ...(attrs.textMessage ? { mensaje: attrs.textMessage } : {}) } } } : {}) }
        : { tipo: "parrafo" }
    case LIST_KIND:
      return { tipo: "lista", ajustes: { minimo: attrs.minEntries, maximo: attrs.maxEntries } }
    case CHOICE_KIND:
      return { tipo: attrs.display === "desplegable" ? "desplegable" : "opciones", ajustes: { opciones } }
    case CHOICES_KIND:
      return { tipo: "casillas", ajustes: { opciones } }
    case NUMBER_KIND:
      return { tipo: "numero", ajustes: { decimales: attrs.decimals === true } }
    case SCALE_KIND:
      return { tipo: "escala", ajustes: { desde, hasta, ...(minLabel ? { etiqueta_desde: minLabel } : {}), ...(maxLabel ? { etiqueta_hasta: maxLabel } : {}) } }
    case DATE_KIND:
      return { tipo: "fecha" }
    case TIME_KIND:
      return { tipo: "hora" }
    case TABLE_KIND:
      return { tipo: "tabla", ajustes: { cuadricula: attrs.table } }
    default:
      return null
  }
}

const blank = (document: DocumentNode): boolean => (document.content ?? []).every((block) => block.type === "paragraph" && (block.content ?? []).length === 0)

export const documentQuestion = (clave: string, nombre: string, document: DocumentNode): FormQuestion | null => {
  const response = soleResponse(document)
  if (response === null && !blank(document)) return null
  const type = response === null ? { tipo: "parrafo" } : questionType(response)
  const question = formQuestionSchema.safeParse({ clave, nombre, obligatoria: response === null || responseRequired(response), ...type })
  return question.success ? question.data : null
}
