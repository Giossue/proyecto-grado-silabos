import { describe, expect, it } from "vitest"
import { cellKeys, cellKinds, tableTraits, printedTable, sheetTable, splitCellKey } from "./sheetTable"
import type { DocumentNode } from "./templateDocument"

const cell = (inline: DocumentNode[], attrs: DocumentNode["attrs"] = {}): DocumentNode => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: inline }] })
const fixed = (value: string, attrs: DocumentNode["attrs"] = {}) => cell(value ? [{ type: "text", text: value }] : [], attrs)
const answer = (id: string, kind = "texto") => cell([{ type: "response", attrs: { kind, options: [], value: null, id, ...(kind === "numero" ? { decimals: true } : {}) } as never }])
const auto = (attrs: DocumentNode["attrs"]) => cell([{ type: "auto", attrs }])
const row = (content: DocumentNode[], repeat?: string): DocumentNode => ({ type: "tableRow", ...(repeat ? { attrs: { repeat: { id: repeat } } } : {}), content })

const unit: DocumentNode = {
  type: "table",
  attrs: { repeat: { id: "tabla_unidad" } },
  content: [
    row([fixed("Unidad No.", { colwidth: [80] }), auto({ kind: "numero" }), fixed("Nombre", { colspan: 2, colwidth: [60, 40] }), answer("nombre")]),
    row([fixed("Semana"), fixed("ACD"), fixed("Tema", { colspan: 3 })]),
    row([auto({ kind: "numero" }), answer("acd", "numero"), { ...answer("tema"), attrs: { colspan: 3 } }], "semana"),
    row([fixed("Total"), auto({ kind: "suma", id: "suma_acd" }), fixed("", { colspan: 3 })]),
  ],
}

describe("la tabla del formulario en la hoja de Word", () => {
  it("se dibuja con su texto fijo, sus celdas combinadas y un campo por cada celda que se llena", () => {
    const { columnas, filas, celdas } = sheetTable("unidades", unit)
    expect(columnas).toEqual([80, 100, 60, 40, 100])
    expect(filas).toBe(4)
    expect(celdas.slice(0, 4)).toEqual([
      { fila: 0, columna: 0, filas: 1, columnas: 1, renglones: [[{ texto: "Unidad No." }]] },
      { fila: 0, columna: 1, filas: 1, columnas: 1, renglones: [[{ clave: "unidades/numero_tabla", nombre: "1, 2, 3…" }]] },
      { fila: 0, columna: 2, filas: 1, columnas: 2, renglones: [[{ texto: "Nombre" }]] },
      { fila: 0, columna: 4, filas: 1, columnas: 1, renglones: [[{ clave: "unidades/nombre", nombre: "Nombre" }]] },
    ])
    expect(cellKeys("unidades", unit)).toEqual(["unidades/numero_tabla", "unidades/nombre", "unidades/numero_semana", "unidades/acd", "unidades/tema", "unidades/suma_acd"])
  })

  it("distingue las celdas que se repiten, las que se calculan solas y los números de fila", () => {
    expect(cellKinds("unidades", unit)).toEqual({
      "unidades/numero_tabla": "numero",
      "unidades/numero_semana": "numero",
      "unidades/acd": "repite",
      "unidades/tema": "repite",
      "unidades/suma_acd": "suma",
    })
  })

  it("resume qué se repite, qué se suma y qué se puede unir", () => {
    const joinable = { ...answer("tema"), attrs: { colspan: 3 }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: null, id: "tema", joinable: true } as never }] }] } as DocumentNode
    const withJoin: DocumentNode = { ...unit, content: unit.content!.map((line, index) => (index === 2 ? row([auto({ kind: "numero" }), answer("acd", "numero"), joinable], "semana") : line)) }
    expect(tableTraits(withJoin)).toEqual({ repiten: ["ACD", "Tema"], suman: 1, unibles: ["Tema"], numeradas: true })
  })

  it("cada celda lleva la alineación del Formulario; a la izquierda no lleva ninguna", () => {
    const aligned: DocumentNode = {
      type: "table",
      content: [
        row([fixed("Unidad", { textAlign: "center" }), fixed("Horas", { textAlign: "right" }), fixed("Tema", { textAlign: "justify" }), fixed("Nota", { textAlign: "left" })]),
        row([{ ...answer("unidad"), attrs: { textAlign: "center" } }, answer("horas", "numero"), { ...answer("tema"), attrs: { textAlign: "justify", colspan: 2 } }]),
      ],
    }
    expect(sheetTable("unidades", aligned).celdas.map((celda) => celda.alineacion ?? null)).toEqual(["center", "right", "justify", null, "center", null, "justify"])
    expect(sheetTable("unidades", aligned).celdas.slice(3, 5)).toEqual([
      { fila: 0, columna: 3, filas: 1, columnas: 1, renglones: [[{ texto: "Nota" }]] },
      { fila: 1, columna: 0, filas: 1, columnas: 1, alineacion: "center", renglones: [[{ clave: "unidades/unidad", nombre: "Unidad" }]] },
    ])
  })

  it("separa la pregunta de su celda", () => {
    expect(splitCellKey("unidades/acd")).toEqual({ question: "unidades", cell: "acd" })
    expect(splitCellKey("unidades")).toBeNull()
  })

  it("se llena con una copia por tabla y una entrada por cada fila que se repite", () => {
    const value = { tabla_unidad: [{ nombre: "Redes", semana: [{ acd: 2, tema: "Capas" }, { acd: 1.5, tema: "IP\nTCP" }] }, { nombre: "Web", semana: [{ acd: 3 }] }] }
    expect(printedTable(unit, value)).toEqual([
      { celdas: { numero_tabla: "1", nombre: "Redes", suma_acd: "3,5" }, filas: { semana: [{ numero_semana: "1", acd: "2", tema: "Capas" }, { numero_semana: "2", acd: "1,5", tema: "IP\nTCP" }] } },
      { celdas: { numero_tabla: "2", nombre: "Web", suma_acd: "3" }, filas: { semana: [{ numero_semana: "3", acd: "3", tema: "" }] } },
    ])
  })

  it("sin nada contestado deja una copia con una fila en blanco", () => {
    expect(printedTable(unit, undefined)).toEqual([{ celdas: { numero_tabla: "1", nombre: "", suma_acd: "" }, filas: { semana: [{ numero_semana: "1", acd: "", tema: "" }] } }])
  })
})
