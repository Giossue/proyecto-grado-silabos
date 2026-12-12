import { describe, expect, it } from "vitest"
import { responseAttrs, responseLines, TABLE_KIND } from "./responseKinds"
import { sumGoals } from "./responseTable"
import { cellAddress, columnLetter, formulaText, parseFormula, suggestedSum } from "./tableFormula"
import { placedCells } from "./tableGrid"
import type { DocumentNode } from "./templateDocument"

const cell = (attrs: DocumentNode["attrs"], ...content: DocumentNode[]): DocumentNode => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content }] })
const text = (value: string, attrs: DocumentNode["attrs"] = {}) => cell(attrs, ...(value ? [{ type: "text", text: value }] : []))
const number = (id: string, kind = "numero") => cell({}, { type: "response", attrs: { kind, options: [], value: null, id, decimals: true, required: false } })
const sum = (id: string, refs: string[][] | null, extra: Record<string, unknown> = {}) => cell({}, { type: "auto", attrs: { kind: "suma", id, ...(refs ? { refs: refs.map((cells) => ({ cells })) } : {}), ...extra } as never })
const row = (content: DocumentNode[], repeat?: string): DocumentNode => ({ type: "tableRow", ...(repeat ? { attrs: { repeat: { id: repeat } } } : {}), content })
const tableOf = (...content: DocumentNode[]): DocumentNode => ({ type: "table", content })
const printed = (table: DocumentNode, value: unknown) => responseLines(responseAttrs({ type: "response", attrs: { kind: TABLE_KIND, options: [], value: value as never, table: table as never } }))
const at = (table: DocumentNode, address: string) => placedCells(table).findIndex((placed) => cellAddress(placed) === address)

const hours = (...total: DocumentNode[]) => tableOf(row([text("Tema"), text("ACD"), text("APE"), text("Suma")]), row([number("tema", "texto"), number("acd"), number("ape"), text("")], "fila"), row([text("Total"), ...total]))

describe("las celdas como en Excel", () => {
  it("cada columna lleva su letra y cada celda su dirección, también las combinadas", () => {
    expect([0, 25, 26, 51, 52].map(columnLetter)).toEqual(["A", "Z", "AA", "AZ", "BA"])
    const table = tableOf(row([text("Uno", { rowspan: 2 }), text("Dos", { colspan: 2 })]), row([text("Tres"), text("Cuatro")]))
    expect(placedCells(table).map(cellAddress)).toEqual(["A1", "B1", "B2", "C2"])
  })

  it("lee una celda, un rango, varias, una columna entera y la suma con +", () => {
    const table = hours(text(""), text(""), text(""))
    const read = (formula: string) => parseFormula(table, at(table, "B3"), formula)
    expect(read("=SUMA(B2)")).toEqual([{ cells: ["acd"] }])
    expect(read("= suma( b2 : c2 )")).toEqual([{ cells: ["acd", "ape"] }])
    expect(read("=SUMA(B2;C2")).toEqual([{ cells: ["acd"] }, { cells: ["ape"] }])
    expect(read("=SUMA(C)")).toEqual([{ cells: ["ape"] }])
    expect(read("=B2+C2")).toEqual([{ cells: ["acd"] }, { cells: ["ape"] }])
    expect(read("=SUMA(C2:B1)")).toEqual([{ cells: ["acd", "ape"] }])
  })

  it("no entiende lo que no es una suma de celdas que se llenan", () => {
    const table = hours(text(""), text(""), text(""))
    expect(["=", "=SUMA", "=SUMA()", "=SUMA(B1)", "=SUMA(B2;Z9)", "=B2-C2", "SUMA(B2)", "=PROMEDIO(B2)", "=SUMA(B2;)"].map((formula) => parseFormula(table, at(table, "B3"), formula))).toEqual(Array(9).fill(null))
  })

  it("propone los números de arriba o, si no hay, los de la izquierda", () => {
    const table = hours(text(""), text(""), text(""))
    expect(suggestedSum(table, at(table, "C3"))).toEqual([{ cells: ["ape"] }])
    expect(suggestedSum(table, at(table, "D2"))).toEqual([{ cells: ["acd", "ape"] }])
    expect(suggestedSum(table, at(table, "A1"))).toEqual([])
  })

  it("se escribe con la dirección de ahora, aunque se agreguen o quiten filas y columnas", () => {
    const formula = (...rows: DocumentNode[]) => {
      const table = tableOf(...rows)
      return formulaText(table, placedCells(table).length - 1)
    }
    const total = (id: string) => row([sum(id, [["a", "b"]])])
    expect(formula(row([number("a")]), row([number("b")]), total("t"))).toBe("=SUMA(A1:A2)")
    expect(formula(row([text("Nueva")]), row([number("a")]), row([number("otra")]), row([number("b")]), total("t"))).toBe("=SUMA(A2:A4)")
    expect(formula(row([number("a")]), total("t"))).toBe("=SUMA(A1)")
    expect(formula(row([text("")]), total("t"))).toBe("=SUMA(#¡REF!)")
    expect(formulaText(hours(sum("t", [["acd"], ["ape"]]), text(""), text("")), 9)).toBe("=SUMA(B2;C2)")
  })
})

describe("lo que suma una fórmula", () => {
  const rows = { fila: [{ acd: 1.5, ape: 2 }, { acd: 3 }] }

  it("abajo, todas las filas que se repiten; en la misma fila, solo las suyas", () => {
    const table = tableOf(row([number("acd"), number("ape"), sum("linea", [["acd", "ape"]])], "fila"), row([sum("uno", [["acd"]]), sum("dos", [["acd", "ape"]]), text("")]))
    expect(printed(table, rows)).toEqual(["1,5 | 2 | 3,5", "3 | 3", "4,5 | 6,5"])
  })

  it("puede sumar otras sumas, y una que se apunta a sí misma no se traba", () => {
    const table = tableOf(row([number("acd"), number("ape")], "fila"), row([sum("uno", [["acd"]]), sum("dos", [["ape"]])]), row([sum("todo", [["uno", "dos"]]), text("")]))
    expect(printed(table, rows)).toEqual(["1,5 | 2", "3", "4,5 | 2", "6,5"])
    const loop = tableOf(row([sum("uno", [["dos"], ["uno"]]), sum("dos", [["uno"], ["acd"]]), number("acd")]))
    expect(printed(loop, { acd: 4 })).toEqual(["4 | 4 | 4"])
  })

  it("suma también las celdas que se agregan en medio del rango", () => {
    const table = tableOf(row([number("a")]), row([number("nueva")]), row([number("b")]), row([sum("t", [["a", "b"]])]))
    expect(printed(table, { a: 1, nueva: 10, b: 100 })).toEqual(["1", "10", "100", "111"])
  })

  it("la meta lleva el nombre de su columna, o el que se le escribió, y una suma sin meta no va a la barra", () => {
    const table = hours(sum("uno", [["acd"]], { goal: "horas_docencia" }), sum("dos", [["ape"]], { goal: "horas_autonomas", label: "AA" }), sum("tres", [["acd"]]))
    expect(sumGoals(table, rows)).toEqual([{ label: "ACD", goal: "horas_docencia", used: 4.5 }, { label: "AA", goal: "horas_autonomas", used: 2 }])
  })
})
