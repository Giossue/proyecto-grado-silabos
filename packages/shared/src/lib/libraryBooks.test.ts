// @vitest-environment node
import { describe, expect, it } from "vitest"
import { bookCommentLine, libraryBooks } from "./libraryBooks"

const block = (...titulos: string[]) => ({
  type: "doc",
  content: [{ type: "documentBlock", attrs: { kind: "bibliografia", props: [], value: { libros: titulos.map((titulo) => ({ autor: "Autor", titulo, anio: "2020" })) } } }],
})
const fields = [
  { key: "bibliografia", label: "Básica", value: block("Álgebra lineal", "Cálculo; tomo 1") },
  { key: "bibliografia_complementaria", label: "Complementaria", value: block("Ejercicios") },
  { key: "verificacion_bibliografia", label: "", value: { type: "doc", content: [{ type: "paragraph" }] } },
]

describe("libraryBooks", () => {
  it("lists the books of each bibliography field with its position", () => {
    expect(libraryBooks(fields)).toEqual([
      { field: "bibliografia", label: "Básica", index: 0, title: "Álgebra lineal", author: "Autor", year: "2020", publisher: "" },
      { field: "bibliografia", label: "Básica", index: 1, title: "Cálculo; tomo 1", author: "Autor", year: "2020", publisher: "" },
      { field: "bibliografia_complementaria", label: "Complementaria", index: 0, title: "Ejercicios", author: "Autor", year: "2020", publisher: "" },
    ])
  })

  it("reads the books from the block kept in `document` when `value` is the drawn table", () => {
    const table = { type: "doc", content: [{ type: "table", content: [] }] }
    expect(libraryBooks([{ key: "bibliografia", label: "Básica", value: table, document: block("Álgebra lineal") }]).map((book) => book.title)).toEqual(["Álgebra lineal"])
  })

  it("reads the book list of a field without blocks as empty", () => {
    expect(libraryBooks([{ key: "x", label: "X", value: null }])).toEqual([])
  })
})

describe("bookCommentLine", () => {
  const [algebra, calculo] = libraryBooks(fields)

  it("names the section and the number of the book, then the reasons in order", () => {
    expect(bookCommentLine(algebra!, ["edicion_desactualizada", "isbn_incorrecto"], null)).toBe(
      "Básica, libro 1: el ISBN es incorrecto y la edición está desactualizada",
    )
  })

  it("adds the other reason and keeps the line free of semicolons", () => {
    expect(bookCommentLine(calculo!, ["codigo_incorrecto", "otro"], "  Falta la 3.ª edición; urgente. ")).toBe(
      "Básica, libro 2: el código del libro es incorrecto y falta la 3.ª edición, urgente",
    )
  })
})
