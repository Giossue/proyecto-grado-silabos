import { describe, expect, it } from "vitest"
import type { TemplateForm } from "../schemas/templateForm"
import { bookCells, librarySections } from "./tableBooks"
import type { DocumentNode } from "./templateDocument"

const text = (value: string): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
const cell = (id: string, kind = "texto"): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind, options: [], value: null, id } }] }] })
const columns: Array<[string, string, string]> = [["Autor(es)", "a", "texto"], ["TÍTULO", "t", "texto"], ["Año de publicación", "y", "numero"], ["Ciudad", "c", "texto"], ["Editorial", "e", "texto"], ["ISBN", "i", "texto"], ["Código", "k", "texto"], ["Fecha", "f", "fecha"], ["Nota", "n", "texto"]]
const tableWith = (repeat: { id: string; library?: boolean }): DocumentNode => ({
  type: "table",
  content: [
    { type: "tableRow", content: columns.map(([name]) => text(name)) },
    { type: "tableRow", attrs: { repeat }, content: columns.map(([, id, kind]) => cell(id, kind)) },
  ],
})

describe("bookCells", () => {
  it("knows each column by its name", () => {
    const table = tableWith({ id: "fila", library: true })
    expect(bookCells(table, { id: "fila" }).map(({ id, field }) => [id, field])).toEqual([["a", "author"], ["t", "title"], ["y", "year"], ["c", "place"], ["e", "publisher"], ["i", "isbn"], ["k", "format"]])
    expect(bookCells(table, { id: "otra" })).toEqual([])
  })
})

describe("librarySections", () => {
  const question = (clave: string, rest: object) => ({ clave, nombre: clave, obligatoria: true, ia_puede_leer: false, ...rest })
  const table = (clave: string, repeat: { id: string; library?: boolean }) => question(clave, { tipo: "tabla", ajustes: { cuadricula: tableWith(repeat) } })
  const form = (...secciones: Array<[string, object[]]>) => ({ secciones: secciones.map(([clave, preguntas]) => ({ clave, titulo: clave, preguntas })) }) as TemplateForm

  it("are the ones with a table whose rows can be looked up in the library", () => {
    expect(librarySections(form(["datos", [question("tema", { tipo: "corta" })]], ["plan", [table("unidades", { id: "fila" })]], ["libros", [question("nota", { tipo: "parrafo" }), table("basica", { id: "fila", library: true })]]))).toEqual(["libros"])
    expect(librarySections({ secciones: [] })).toEqual([])
  })
})
