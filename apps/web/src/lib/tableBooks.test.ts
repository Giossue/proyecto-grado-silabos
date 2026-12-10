import { describe, expect, it } from "vitest"
import type { CatalogBook } from "@/api/libraryCatalog"
import { bookCells, withBook } from "@/lib/tableBooks"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const text = (value: string): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
const cell = (id: string, kind = "texto"): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind, options: [], value: null, id } }] }] })
const repeat = { id: "fila", library: true }
const columns: Array<[string, string, string]> = [["Autor(es)", "a", "texto"], ["TÍTULO", "t", "texto"], ["Año de publicación", "y", "numero"], ["Ciudad", "c", "texto"], ["Editorial", "e", "texto"], ["ISBN", "i", "texto"], ["Código", "k", "texto"], ["Fecha", "f", "fecha"], ["Nota", "n", "texto"]]
const table: DocumentNode = {
  type: "table",
  content: [
    { type: "tableRow", content: columns.map(([name]) => text(name)) },
    { type: "tableRow", attrs: { repeat }, content: columns.map(([, id, kind]) => cell(id, kind)) },
  ],
}
const book: CatalogBook = { id: "1", title: " Windows  NT ", author: "Wyatt, Allen L", year: "c1994", place: "", publisher: "McGraw-Hill", isbn: "84-481", call_number: "005", format: "Libro físico", kind: "Libro", locations: [] }

describe("Los libros de una «Tabla»", () => {
  it("reconoce cada columna por su nombre", () => {
    expect(bookCells(table, repeat).map(({ id, field }) => [id, field])).toEqual([["a", "author"], ["t", "title"], ["y", "year"], ["c", "place"], ["e", "publisher"], ["i", "isbn"], ["k", "format"]])
    expect(bookCells(table, { id: "otra" })).toEqual([])
  })

  it("pone el libro en una fila nueva, o en la última si está en blanco", () => {
    const written = { a: "Wyatt, Allen L", t: "Windows NT", y: 1994, c: "N/A", e: "McGraw-Hill", i: "84-481", k: "Libro físico" }
    expect(withBook([{}], bookCells(table, repeat), book)).toEqual([written])
    expect(withBook([{ a: "Otro" }], bookCells(table, repeat), book)).toEqual([{ a: "Otro" }, written])
    expect(withBook([], bookCells(table, repeat), { ...book, year: "s. f." })).toEqual([{ ...written, y: undefined }].map(({ y: _year, ...row }) => { void _year; return row }))
  })
})
