import { trimEnds } from "./trimEnds"
import { LIBRARY_COMMENT_REASONS, OTHER_REASON } from "../schemas/library"
import { RESPONSE_NODE, TABLE_KIND } from "./responseKinds"
import { isTable, printedCopies, tableAnswered } from "./responseTable"
import { bookCells, type BookField } from "./tableBooks"
import type { DocumentNode } from "./templateDocument"

export type LibraryBook = { field: string; label: string; index: number; title: string; author: string; year: string; publisher: string }

type FieldLike = { key?: unknown; label?: unknown; value?: unknown; document?: unknown }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "")

const NAMES: Partial<Record<BookField, string>> = { title: "titulo", author: "autor", year: "anio", publisher: "editorial" }

function tableRows(table: DocumentNode, value: unknown): Record<string, unknown>[] {
  return printedCopies(table, value)
    .flatMap(({ lines }) => lines)
    .flatMap(({ repeat, answers }) => {
      if (repeat?.library !== true || !tableAnswered(answers)) return []
      return [Object.fromEntries(bookCells(table, repeat).flatMap(({ id, field }) => (NAMES[field] === undefined ? [] : [[NAMES[field], answers[id]]])))]
    })
}

function bookRows(node: unknown): Record<string, unknown>[] {
  if (!isRecord(node)) return []
  if (node.type === RESPONSE_NODE && isRecord(node.attrs) && node.attrs.kind === TABLE_KIND) return isTable(node.attrs.table) ? tableRows(node.attrs.table, node.attrs.value) : []
  const books = isRecord(node.attrs) && isRecord(node.attrs.value) ? node.attrs.value.libros : undefined
  if (Array.isArray(books)) return books.map((book) => (isRecord(book) ? book : {}))
  return Array.isArray(node.content) ? node.content.flatMap(bookRows) : []
}

export function libraryBooks(fields: readonly FieldLike[]): LibraryBook[] {
  return fields.flatMap((field) => {
    const key = text(field.key)
    const label = text(field.label) || "Bibliografía"
    const rows = bookRows(field.document)
    return (rows.length > 0 ? rows : bookRows(field.value)).map((book, index) => ({ field: key, label, index, title: text(book.titulo), author: text(book.autor), year: text(book.anio), publisher: text(book.editorial) }))
  })
}

const withoutSemicolons = (value: string): string => value.replace(/\s*;\s*/g, ", ")

const lowerFirst = (value: string): string => value.charAt(0).toLocaleLowerCase("es") + value.slice(1)

const spanishList = (items: string[]): string => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`)

export function bookName(book: LibraryBook): string {
  return `${book.label}, libro ${book.index + 1}`
}

/** «el libro no está disponible en biblioteca y el ISBN es incorrecto»: the reasons chosen for one book. */
export function bookReasons(codes: readonly string[], other: string | null): string {
  const reasons = Object.keys(LIBRARY_COMMENT_REASONS)
    .filter((code) => code !== OTHER_REASON && codes.includes(code))
    .map((code) => lowerFirst(LIBRARY_COMMENT_REASONS[code]!))
  const written = trimEnds(withoutSemicolons((other ?? "").trim()), ". ", { start: false })
  if (codes.includes(OTHER_REASON) && written) reasons.push(lowerFirst(written))
  return spanishList(reasons)
}

export function bookCommentLine(book: LibraryBook, codes: readonly string[], other: string | null): string {
  return `${bookName(book)}: ${bookReasons(codes, other)}`
}

/** «Libro 1»: where a book's comment points inside its field, as Coordinación's comments do. */
export const bookPart = (book: Pick<LibraryBook, "index">): string => `Libro ${book.index + 1}`
