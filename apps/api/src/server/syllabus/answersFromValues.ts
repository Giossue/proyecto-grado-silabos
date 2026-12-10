import { FREE_TEXT_KIND, LIST_KIND, RESPONSE_NODE, responseAttrs, TABLE_KIND, type ResponseAttrs, type ResponseOption } from "@silabos/shared/lib/responseKinds"
import { answerSchemaFor, isEmptyAnswer } from "@silabos/shared/lib/templateAnswers"
import { nodesOfType, type DocumentNode } from "@silabos/shared/lib/templateDocument"
import type { FormQuestion } from "@silabos/shared/schemas/templateForm"

const CHOICE_TYPES = new Set(["opciones", "desplegable", "casillas"])
const NUMBER_TYPES = new Set(["numero", "escala"])
const TEXT_TYPES = new Set(["corta", "fecha", "hora"])

function soleResponse(value: DocumentNode): ResponseAttrs | null {
  const blocks = value.content ?? []
  const inlines = blocks.flatMap((block) => block.content ?? [])
  if (blocks.length === 0 || blocks.some((block) => block.type !== "paragraph") || inlines.length !== 1 || inlines[0].type !== RESPONSE_NODE) return null
  return responseAttrs(inlines[0])
}

function tidy(node: DocumentNode): DocumentNode {
  const { attrs, marks, content, ...rest } = node
  return {
    ...rest,
    ...(attrs !== undefined && !Array.isArray(attrs) ? { attrs } : {}),
    ...(marks !== undefined ? { marks: marks.map(({ attrs: markAttrs, ...mark }) => (markAttrs !== undefined && !Array.isArray(markAttrs) ? { ...mark, attrs: markAttrs } : mark)) } : {}),
    ...(content !== undefined ? { content: content.map(tidy) } : {}),
  }
}

function textDocument(text: string): DocumentNode {
  return { type: "doc", content: text.split("\n").map((line) => (line === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: line }] })) }
}

function hasText(document: DocumentNode): boolean {
  return nodesOfType(document, "text").some((node) => (node.text ?? "").trim() !== "")
}

function optionTitles(options: ResponseOption[], value: unknown): unknown {
  const title = (chosen: unknown) => options.find((option) => option.const === chosen)?.title
  if (!Array.isArray(value)) return title(value)
  return value.map(title).filter((chosen) => chosen !== undefined)
}

function numberOf(value: unknown): unknown {
  return typeof value === "string" && value.trim() !== "" ? Number(value) : value
}

function rawAnswer(question: FormQuestion, value: DocumentNode): unknown {
  const response = soleResponse(value)
  if (question.tipo === "parrafo") {
    if (response?.kind === FREE_TEXT_KIND) return typeof response.value === "string" ? textDocument(response.value) : undefined
    return hasText(value) ? tidy(value) : undefined
  }
  if (response === null) return undefined
  if (CHOICE_TYPES.has(question.tipo)) return optionTitles(response.options, response.value)
  if (NUMBER_TYPES.has(question.tipo)) return numberOf(response.value)
  if (question.tipo === "lista") return response.kind === LIST_KIND ? response.value : undefined
  if (question.tipo === "tabla") return response.kind === TABLE_KIND ? response.value : undefined
  return TEXT_TYPES.has(question.tipo) ? response.value : undefined
}

export function answerFromValue(question: FormQuestion, value: DocumentNode | null): unknown {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined
  const answer = rawAnswer(question, value)
  if (answer === undefined || isEmptyAnswer(question, answer)) return undefined
  return answerSchemaFor(question).safeParse(answer).success ? answer : undefined
}
