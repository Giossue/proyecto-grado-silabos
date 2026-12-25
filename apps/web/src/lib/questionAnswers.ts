import { FREE_TEXT_KIND, RESPONSE_NODE, responseAttrs, TABLE_KIND, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { tableAnswered } from "@silabos/shared/lib/responseTable"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type Answered = { template?: DocumentNode | null; value?: DocumentNode | null }

const BLANK_DOCUMENT: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }

const responseIn = (document: DocumentNode | null | undefined): DocumentNode | null =>
  !document ? null : document.type === RESPONSE_NODE ? document : ((document.content ?? []).map(responseIn).find((node) => node !== null) ?? null)

const withValue = (document: DocumentNode, value: unknown): DocumentNode =>
  document.type === RESPONSE_NODE
    ? { ...document, attrs: { ...document.attrs, value: value as never } }
    : document.content
      ? { ...document, content: document.content.map((child) => withValue(child, value)) }
      : document

const blankDocument = (document: DocumentNode): boolean =>
  document.type === "text" ? !document.text?.trim() : ["doc", "paragraph"].includes(document.type) && (document.content ?? []).every(blankDocument)

const emptyAnswer = (kind: string, value: unknown): boolean =>
  value === null || value === undefined || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0) || (kind === TABLE_KIND && !tableAnswered(value))

export const responseOf = ({ template, value }: Answered): ResponseAttrs | null => {
  const question = responseIn(template)
  if (!question) return null
  const attrs = responseAttrs(question)
  if (attrs.kind === FREE_TEXT_KIND && attrs.singleLine !== true) return null
  const answer = responseIn(value)
  return answer ? { ...attrs, value: responseAttrs(answer).value } : attrs
}

export const withAnswer = (template: DocumentNode, answer: unknown): DocumentNode => withValue(template, answer)

/** Una respuesta suelta, puesta en su pregunta como si se acabara de escribir. */
export const valueOf = (field: Answered, answer: unknown): DocumentNode =>
  field.template && responseOf(field) ? withAnswer(field.template, answer) : ((answer as DocumentNode | null) ?? BLANK_DOCUMENT)

export const textOf = ({ value }: Answered): DocumentNode => (value && !responseIn(value) ? value : BLANK_DOCUMENT)

export const answerOf = (field: Answered): unknown => {
  const response = responseOf(field)
  if (response) return emptyAnswer(response.kind, response.value) ? null : response.value
  return field.value && !responseIn(field.value) && !blankDocument(field.value) ? field.value : null
}
