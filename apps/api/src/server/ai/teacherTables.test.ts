import { describe, expect, it } from "vitest"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { teacherTableText } from "./teacherTables"

const words = (text: string): DocumentNode => ({ type: "text", text })
const asked = (id: string, kind = "texto", rest: Record<string, unknown> = {}): DocumentNode => ({ type: "response", attrs: { kind, id, options: [], value: null, ...rest } as never })
const auto = (kind: string, goal?: string): DocumentNode => ({ type: "auto", attrs: { kind, id: `${kind}_1`, ...(goal ? { goal } : {}) } })
const cell = (...content: DocumentNode[]): DocumentNode => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content }] })
const row = (cells: DocumentNode[], repeat?: Record<string, unknown>): DocumentNode => ({ type: "tableRow", ...(repeat ? { attrs: { repeat } } : {}), content: cells })
const table = (rows: DocumentNode[], repeat?: Record<string, unknown>): DocumentNode => ({ type: "table", ...(repeat ? { attrs: { repeat } } : {}), content: rows })

const books = table([row(["Autor", "Año"].map((name) => cell(words(name)))), row([cell(asked("autor")), cell(asked("anio", "numero"))], { id: "libro", library: true })])
const text = (grid: DocumentNode, value: unknown, hours: Record<string, string> = {}) => teacherTableText(grid, value, hours).split("\n")

describe("a table as the assistant reads it", () => {
  it("names each column and says what is missing, also when it is empty", () => {
    expect(text(books, null)).toEqual([
      "Autor | Año",
      "Fila 1: Autor: [sin llenar] | Año: [número sin escribir]",
      "El docente puede agregar más filas con «Agregar fila».",
      "Puede llenar una fila con un libro del catálogo con «Buscar en la biblioteca física».",
    ])
  })

  it("shows what the teacher wrote, row by row", () => {
    expect(text(books, { libro: [{ autor: "Grossman", anio: 2019 }, { autor: "Kolman" }] }).slice(1, 3)).toEqual(["Fila 1: Autor: Grossman | Año: 2019", "Fila 2: Autor: Kolman | Año: [número sin escribir]"])
  })

  it("repeats a table that the teacher adds, with its number, and counts the hours it spreads", () => {
    const units = table(
      [
        row([cell(words("Unidad No.")), cell(auto("numero"))]),
        row([cell(words("Nombre")), cell(asked("nombre"))]),
        row([cell(words("Semana")), cell(words("ACD"))]),
        row([cell(asked("semana")), cell(asked("acd", "numero"))], { id: "semana" }),
        row([cell(words("Total")), cell(auto("suma", "horas_docencia"))]),
      ],
      { id: "unidad" },
    )

    expect(text(units, { unidad: [{ nombre: "Matrices", semana: [{ semana: "1", acd: 20 }, { semana: "2", acd: 10 }] }, {}] }, { horas_docencia: "48" })).toEqual([
      "Tabla 1:",
      "Unidad No. | 1",
      "Nombre: Matrices",
      "Semana | ACD",
      "Fila 1: Semana: 1 | ACD: 20",
      "Fila 2: Semana: 2 | ACD: 10",
      "Total | 30",
      "Tabla 2:",
      "Unidad No. | 2",
      "Nombre: [sin llenar]",
      "Fila 1: Semana: [sin llenar] | ACD: [número sin escribir]",
      "Total | [se calcula solo]",
      "El docente puede agregar más filas con «Agregar fila».",
      "El docente puede agregar más tablas como esta con «Agregar tabla».",
      "Totales que se piden en la tabla: ACD 30 de 48. Cada total suma las filas tal como están escritas, sin multiplicarlas, y «Enviar» rechaza el sílabo mientras alguno no se cumpla.",
    ])
  })

  it("explains a column that numbers its rows by itself, so that nobody puts several numbers in one row", () => {
    const weeks = (header: string) =>
      table(
        [row([cell(words("Unidad No.")), cell(auto("numero"))]), row([cell(words("Tema")), cell(words(header))]), row([cell(asked("tema")), cell(auto("numero"))], { id: "fila" })],
        { id: "unidad" },
      )
    const note = "se numera sola y no se escribe en ella: cada fila lleva un solo número, nunca varios, así que «1 a 4» son cuatro filas. «Enviar» no exige una cantidad de filas."

    expect(text(weeks("Semanas"), { unidad: [{ fila: [{ tema: "Límites" }, { tema: "Derivadas" }] }] })).toEqual([
      "Tabla 1:",
      "Unidad No. | 1",
      "Tema | Semanas",
      "Fila 1: Tema: Límites | 1",
      "Fila 2: Tema: Derivadas | 2",
      `La columna «Semanas» ${note}`,
      "El docente puede agregar más filas con «Agregar fila».",
      "El docente puede agregar más tablas como esta con «Agregar tabla».",
    ])
    expect(text(weeks(""), null).find((line) => line.includes("se numera sola"))).toBe(`La columna del número ${note}`)
    expect(text(books, null).join()).not.toContain("se numera sola")
  })

  it("offers the options of a choice and says which cells are marked with an X", () => {
    const mark = { display: "marca", options: [{ const: "x", title: "X" }] }
    const grid = table([
      row(["Alta", "Baja", "Modalidad"].map((name) => cell(words(name)))),
      row([cell(asked("alta", "una", mark)), cell(asked("baja", "una", mark)), cell(asked("modo", "una", { options: [{ const: "o1", title: "En línea" }, { const: "o2", title: "Presencial" }] }))]),
    ])

    expect(text(grid, { alta: "x" })).toEqual(["Alta | Baja | Modalidad", "Alta: X | Baja: [sin marcar] | Modalidad: [sin elegir: En línea · Presencial]"])
  })
})
