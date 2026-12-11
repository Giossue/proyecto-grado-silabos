import type { TemplateForm } from "../schemas/templateForm"
import { FREE_TEXT_KIND, NUMBER_KIND, responseAttrs } from "./responseKinds"
import { columnName, repeatOf, responseId, tableResponses, type Repeat } from "./responseTable"
import type { DocumentNode } from "./templateDocument"

export type BookField = "author" | "title" | "year" | "place" | "publisher" | "isbn" | "format"
export type BookCell = { id: string; field: BookField; kind: string }

const COLUMNS: Record<string, BookField> = { autor: "author", autores: "author", titulo: "title", ano: "year", ciudad: "place", editorial: "publisher", isbn: "isbn", codigo: "format" }

const fieldOf = (column: string): BookField | undefined =>
  column
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .map((word) => (Object.hasOwn(COLUMNS, word) ? COLUMNS[word] : undefined))
    .find((field) => field !== undefined)

export const bookCells = (table: DocumentNode, repeat: Repeat): BookCell[] => {
  const row = (table.content ?? []).find((line) => repeatOf(line)?.id === repeat.id)
  return (row ? tableResponses(row) : []).flatMap((response) => {
    const id = responseId(response)
    const field = fieldOf(columnName(table, id))
    const { kind } = responseAttrs(response)
    return field && (kind === FREE_TEXT_KIND || kind === NUMBER_KIND) ? [{ id, field, kind }] : []
  })
}

const holdsBooks = (table: DocumentNode): boolean => (table.content ?? []).some((row) => repeatOf(row)?.library === true)

export const librarySections = (form: TemplateForm): string[] =>
  form.secciones.filter(({ preguntas }) => preguntas.some((question) => question.tipo === "tabla" && holdsBooks(question.ajustes.cuadricula))).map(({ clave }) => clave)
