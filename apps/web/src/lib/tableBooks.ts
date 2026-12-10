import type { CatalogBook } from "@/api/libraryCatalog"
import { FREE_TEXT_KIND, NUMBER_KIND, RESPONSE_TEXT_LENGTH, responseAttrs } from "@silabos/shared/lib/responseKinds"
import { columnName, repeatOf, responseId, tableAnswered, tableResponses, type Repeat, type TableAnswers } from "@silabos/shared/lib/responseTable"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type BookField = "author" | "title" | "year" | "place" | "publisher" | "isbn" | "format"
export type BookCell = { id: string; field: BookField; kind: string }

const COLUMNS: Record<string, BookField> = { autor: "author", autores: "author", titulo: "title", ano: "year", ciudad: "place", editorial: "publisher", isbn: "isbn", codigo: "format" }
const MISSING = "N/A"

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

const bookAnswers = (cells: BookCell[], book: CatalogBook): TableAnswers =>
  Object.fromEntries(
    cells.flatMap(({ id, field, kind }): Array<[string, unknown]> => {
      const text = book[field].replace(/\s+/g, " ").trim()
      if (kind === FREE_TEXT_KIND) return [[id, (text || MISSING).slice(0, RESPONSE_TEXT_LENGTH)]]
      const number = /\d+/.exec(text)
      return number ? [[id, Number(number[0])]] : []
    }),
  )

export const withBook = (rows: TableAnswers[], cells: BookCell[], book: CatalogBook): TableAnswers[] => {
  const last = rows.at(-1)
  return [...(last && !tableAnswered(last) ? rows.slice(0, -1) : rows), bookAnswers(cells, book)]
}
