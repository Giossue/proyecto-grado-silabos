import type { CatalogBook } from "@/api/libraryCatalog"
import { FREE_TEXT_KIND, RESPONSE_TEXT_LENGTH } from "@silabos/shared/lib/responseKinds"
import { tableAnswered, type TableAnswers } from "@silabos/shared/lib/responseTable"
import type { BookCell } from "@silabos/shared/lib/tableBooks"

const MISSING = "N/A"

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
