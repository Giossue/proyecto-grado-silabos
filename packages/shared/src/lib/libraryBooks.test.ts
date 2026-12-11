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

  it("reads the books from a table of the form, skipping the rows left blank", () => {
    const cell = (content: object) => ({ type: "tableCell", content: [{ type: "paragraph", content: [content] }] })
    const title = (text: string) => cell({ type: "text", text })
    const answer = (id: string, kind = "texto") => cell({ type: "response", attrs: { kind, options: [], value: "", id } })
    const tableWith = (repeat: object) => ({
      type: "table",
      content: [
        { type: "tableRow", content: ["Autor", "Título", "Año", "Editorial"].map(title) },
        { type: "tableRow", attrs: { repeat }, content: [answer("a"), answer("t"), answer("y", "numero"), answer("e")] },
      ],
    })
    const value = { fila: [{ a: "Wyatt", t: "Windows NT", y: 1994, e: "McGraw-Hill" }, {}, { t: "Cálculo" }] }
    const document = (repeat: object) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value, table: tableWith(repeat) } }] }] })
    const drawn = { type: "doc", content: [tableWith({ id: "fila", library: true })] }

    expect(libraryBooks([{ key: "basica", label: "Básica", value: document({ id: "fila", library: true }), document: drawn }])).toEqual([
      { field: "basica", label: "Básica", index: 0, title: "Windows NT", author: "Wyatt", year: "1994", publisher: "McGraw-Hill" },
      { field: "basica", label: "Básica", index: 1, title: "Cálculo", author: "", year: "", publisher: "" },
    ])
    expect(libraryBooks([{ key: "plan", label: "Plan", value: document({ id: "fila" }) }])).toEqual([])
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
