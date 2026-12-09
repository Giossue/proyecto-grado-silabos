import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  canMoveColumn,
  canMoveRow,
  designTables,
  fixedLayoutTable,
  fixedTableRows,
  insertColumn,
  insertRow,
  mergeDown,
  mergeRight,
  moveColumn,
  moveRow,
  placeCells,
  placeLayoutErrors,
  questionScope,
  removeColumn,
  removeRow,
  rowsOf,
  scopeChoices,
  splitCell,
  tableAt,
  withTable,
  type LayoutTable,
} from "@/lib/templateLayout"

type Json = Record<string, unknown>
const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const official = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { tablas: Record<string, Json> }
const tableOf = (kind: string, index = 0): LayoutTable => {
  const code = official.tablas[kind]!
  return tableAt(code, designTables(code)[index]!.path)!
}
const shape = (table: LayoutTable): number[][] => {
  const placement = placeCells(rowsOf(table))
  return rowsOf(table).map((_, row) => Array.from({ length: placement.columns }, (_, col) => {
    const cell = placement.at(row, col)
    return cell ? cell.row * 100 + cell.index : -1
  }))
}
const complete = (table: LayoutTable): boolean => shape(table).every((row) => row.every((cell) => cell >= 0)) && rowsOf(table).every((row) => (row.celdas as unknown[]).length > 0)

describe("templateLayout", () => {
  it("encuentra las tablas del diseño, también dentro de una repetición, con el alcance de sus datos", () => {
    expect(designTables(official.tablas.contribucion_perfil!).map((table) => table.where)).toEqual(["diseño.0"])
    expect(designTables(official.tablas.evaluacion!).map((table) => table.where)).toEqual(["diseño.0", "diseño.1"])
    const [units] = designTables(official.tablas.unidades!)
    expect(units!.where).toBe("diseño.0.contenido.0")
    expect(units!.notes).toEqual(["Se repite por «unidades»"])
    expect(scopeChoices(units!.scope).lists).toEqual([{ value: "semanas", label: "semana" }])
    expect(scopeChoices(units!.scope).sums.map((item) => item.value)).toEqual(["semanas.*.semana", "semanas.*.acd_h", "semanas.*.ape_h", "semanas.*.aa_h"])
    expect(scopeChoices(designTables(official.tablas.identificacion!)[0]!.scope).choices.map((item) => item.value)).toEqual(["disability.answer"])
  })

  it.each(Object.keys(official.tablas))("cada celda de «%s» ocupa su lugar y reemplazar la tabla sin cambios da el mismo JSON", (kind) => {
    const code = official.tablas[kind]!
    for (const found of designTables(code)) {
      const table = tableAt(code, found.path)!
      expect(complete(table)).toBe(true)
      expect(JSON.stringify(withTable(code, found.path, table))).toBe(JSON.stringify(code))
    }
  })

  it("combinar y separar vuelve a la misma forma, con los anchos", () => {
    const table = tableOf("identificacion")
    const merged = mergeRight(table, 3, 0)
    expect(complete(merged)).toBe(true)
    expect(complete(splitCell(merged, 3, 0))).toBe(true)
    const header = tableOf("contribucion_perfil")
    expect(shape(splitCell(mergeRight(header, 1, 0), 1, 0))).toEqual(shape(header))
    const down = mergeDown(tableOf("contribucion_perfil"), 1, 0)
    expect((rowsOf(down)[1]!.celdas as Json[])[0]).toMatchObject({ filas_combinadas: 2 })
    expect(complete(down)).toBe(true)
    expect(shape(splitCell(down, 1, 0))).toEqual(shape(tableOf("contribucion_perfil")))
    const widths = splitCell(table, 0, 0)
    expect((rowsOf(widths)[0]!.celdas as Json[]).map((cell) => cell.anchos)).toEqual([[144], [66], [38], [28], [50], [25], [109], [84], [81]])
    expect(JSON.stringify(rowsOf(mergeRight(mergeRight(widths, 0, 0), 0, 0))[0]!.celdas)).toContain("[144,66,38]")
  })

  it("agregar y quitar filas y columnas mantiene la tabla completa y vuelve al original", () => {
    for (const kind of ["contribucion_perfil", "identificacion", "bibliografia"]) {
      const table = tableOf(kind)
      const columns = placeCells(rowsOf(table)).columns
      for (let col = 0; col <= columns; col += 1) {
        const wider = insertColumn(table, col)
        expect(complete(wider), `${kind} columna ${col}`).toBe(true)
        expect(placeCells(rowsOf(wider)).columns).toBe(columns + 1)
        expect(shape(removeColumn(wider, col)), `${kind} columna ${col}`).toEqual(shape(table))
      }
      for (let row = 0; row <= rowsOf(table).length; row += 1) {
        const taller = insertRow(table, row, Math.max(0, row - 1))
        expect(complete(taller), `${kind} fila ${row}`).toBe(true)
        expect(rowsOf(taller)).toHaveLength(rowsOf(table).length + 1)
        expect(shape(removeRow(taller, row)), `${kind} fila ${row}`).toEqual(shape(table))
      }
    }
  })

  it("quitar una fila con celdas combinadas hacia abajo las pasa a la fila siguiente", () => {
    const table = removeRow(tableOf("contribucion_perfil"), 0)
    expect(complete(table)).toBe(true)
    expect((rowsOf(table)[0]!.celdas as Json[]).map((cell) => cell.texto)).toEqual(["Resultados de aprendizaje de la asignatura", "ALTA (A)", "MEDIA (M)", "BAJA (B)", "Resultados de aprendizaje que aportan al perfil de egreso de la carrera"])
  })

  it("mover filas y columnas solo cuando ninguna celda combinada queda partida", () => {
    const table = tableOf("contribucion_perfil")
    expect(canMoveRow(table, 0, 1)).toBe(false)
    expect(canMoveColumn(table, 1, 1)).toBe(true)
    expect(canMoveColumn(table, 0, 1)).toBe(false)
    const moved = moveColumn(table, 1, 1)
    expect((rowsOf(moved)[2]!.celdas as Json[]).map((cell) => cell.opcion ?? cell.campo)).toEqual(["resultado", "media", "alta", "baja", "perfil"])
    expect((rowsOf(moved)[1]!.celdas as Json[]).map((cell) => cell.texto)).toEqual(["MEDIA (M)", "ALTA (A)", "BAJA (B)"])
    expect(shape(moveColumn(moved, 2, -1))).toEqual(shape(table))
    const books = tableOf("bibliografia")
    expect(rowsOf(moveRow(books, 0, 1))[0]!.repetir_por).toBe("libros")
  })

  it("pone el error del servidor en la celda o la fila que nombra, y lo demás aparte", () => {
    const table = tableOf("contribucion_perfil")
    const placed = placeLayoutErrors({
      definition: [
        "tablas.contribucion_perfil.diseño: «perfil» no es un dato del valor del bloque.",
        "tablas.contribucion_perfil.diseño.0.filas.1.celdas.2.estilo: el estilo «x» no está en «estilos».",
        "tablas.contribucion_perfil.diseño: «filas» no es una lista del valor.",
        "tablas.contribucion_perfil.titulo: falta el título.",
      ],
    }, "contribucion_perfil", "diseño.0", table)
    expect(Object.keys(placed.cells)).toEqual(["2.4", "1.2"])
    expect(placed.rows["2"]?.[0]).toContain("no es una lista")
    expect(placed.rest).toEqual(["tablas.contribucion_perfil.titulo: falta el título."])
  })
})

describe("fixed tables the admin writes", () => {
  const rows = [
    { cells: [{ text: "INDICADORES", header: true, rowspan: 2, width: [200], background: "#4F81BD", color: "#FFFFFF", align: "center" as const, bold: true, size: 9 }, { text: "PRIMER PARCIAL", header: true, colspan: 2 }] },
    { cells: [{ text: "Puntos" }, { variable: "horas_practicas" }] },
  ]

  it("opens the cells in the layout grid and gives them back unchanged", () => {
    const layout = fixedLayoutTable(rows)
    expect(layout.filas).toEqual([
      { celdas: [{ texto: "INDICADORES", es_encabezado: true, filas_combinadas: 2, anchos: [200], fondo: "#4F81BD", color_texto_celda: "#FFFFFF", alineacion: "centro", negrita_celda: true, "tamaño_texto": 9 }, { texto: "PRIMER PARCIAL", es_encabezado: true, columnas_combinadas: 2 }] },
      { celdas: [{ texto: "Puntos" }, { variable: "horas_practicas" }] },
    ])
    expect(fixedTableRows(layout)).toEqual(rows)
  })

  it("keeps merges and new rows made in the grid", () => {
    const merged = fixedTableRows(mergeRight(fixedLayoutTable(rows), 1, 0))
    expect(merged[1]!.cells).toEqual([{ text: "Puntos", colspan: 2 }])
    const added = fixedTableRows(insertRow(fixedLayoutTable(rows), 2, 1))
    expect(added).toHaveLength(3)
    expect(added[2]!.cells.every((cell) => cell.text === "")).toBe(true)
  })

  it("opens cells with teacher answers and mixed text, and gives them back unchanged", () => {
    const asked = [
      { cells: [{ parts: [{ text: "FACULTAD: " }, { variable: "nombre_facultad" }], header: true, colspan: 9 }] },
      { cells: [{ question: "answer", option: "si", rowspan: 2 }, { parts: [{ text: "Tipo: " }, { question: "type" }] }, { question: "type" }] },
    ]
    const layout = fixedLayoutTable(asked)
    expect(layout.filas).toEqual([
      { celdas: [{ contenido: [{ texto: "FACULTAD: " }, { variable: "nombre_facultad" }], es_encabezado: true, columnas_combinadas: 9 }] },
      { celdas: [{ campo: "answer", opcion: "si", filas_combinadas: 2 }, { contenido: [{ texto: "Tipo: " }, { campo: "type" }] }, { campo: "type" }] },
    ])
    expect(fixedTableRows(layout)).toEqual(asked)
  })

  it("offers the questions of the table as fields of its cells", () => {
    const scope = questionScope([
      { key: "answer", title: "Estudiantes con discapacidad", type: "choice", options: [{ value: "si", label: "Sí" }, { value: "no", label: "No" }] },
      { key: "type", title: "Tipo de discapacidad", type: "text", max_length: 500 },
    ])
    expect(scopeChoices(scope).values).toEqual([{ value: "answer", label: "Estudiantes con discapacidad" }, { value: "type", label: "Tipo de discapacidad" }])
    expect(scopeChoices(scope).choices).toEqual([{ value: "answer", label: "Estudiantes con discapacidad", options: [{ value: "si", label: "Sí" }, { value: "no", label: "No" }] }])
  })
})
