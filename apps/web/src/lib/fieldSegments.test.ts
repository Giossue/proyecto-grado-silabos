import { describe, expect, it } from "vitest"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import {
  cellText,
  columnNames,
  emptyText,
  fieldSegments,
  joinSegments,
  levelColumns,
  rowLevel,
  withCellText,
  withRowLevel,
  type FieldSegment,
} from "@/lib/fieldSegments"

const CELL_ATTRS = { bold: null, italic: null, colspan: 1, rowspan: 1, colwidth: null, textAlign: null }
const paragraph = (text: string): DocumentNode => ({ type: "paragraph", attrs: { textAlign: "left" }, ...(text ? { content: [{ type: "text", text }] } : {}) })
const cell = (text: string, type = "tableCell", attrs: Record<string, unknown> = {}): DocumentNode => ({ type, attrs: { ...CELL_ATTRS, ...attrs }, content: [paragraph(text)] })
const header = (text: string, attrs: Record<string, unknown> = {}): DocumentNode => cell(text, "tableHeader", attrs)
const row = (...cells: DocumentNode[]): DocumentNode => ({ type: "tableRow", content: cells })
const body = (...texts: string[]): DocumentNode => row(...texts.map((text) => cell(text)))

const levelTable = (...rows: DocumentNode[]): DocumentNode => ({
  type: "table",
  content: [
    row(header("Resultados de aprendizaje de la asignatura", { rowspan: 2 }), header("Nivel de contribución", { colspan: 3 }), header("Resultados que aportan al perfil", { rowspan: 2 })),
    row(header("ALTA (A)"), header("MEDIA (M)"), header("BAJA (B)")),
    ...rows,
  ],
})

const stored: DocumentNode = {
  type: "doc",
  attrs: { ownText: true, teacherDefault: true, teacherOptions: { kind: "una", options: ["Alta"] } },
  content: [
    paragraph("Antes de la tabla"),
    levelTable(body("Analiza datos", "x", "", "", "Resuelve problemas"), {
      type: "tableRow",
      content: [{ type: "tableCell", attrs: CELL_ATTRS, content: [paragraph("Primera línea"), paragraph("Segunda línea")] }, cell(""), cell("X"), cell(""), cell("")],
    }),
    { type: "paragraph" },
  ],
}

const changed = (segments: FieldSegment[], index: number, next: FieldSegment): FieldSegment[] => segments.map((segment, at) => (at === index ? next : segment))

describe("el campo partido en texto y tablas", () => {
  it("separa el texto de cada tabla de primer nivel, en orden", () => {
    const segments = fieldSegments(stored)
    expect(segments.map((segment) => segment.kind)).toEqual(["text", "table", "text"])
    expect(segments[1]).toMatchObject({ kind: "table", order: 0 })
  })

  it("sin cambios vuelve a unir el mismo documento, con sus marcas de la raíz", () => {
    expect(joinSegments(stored, fieldSegments(stored))).toEqual(stored)
  })

  it("una tabla sola queda sola, y el párrafo vacío guardado tras ella se conserva", () => {
    const onlyTable: DocumentNode = { type: "doc", content: [levelTable(body("", "", "", "", ""))] }
    expect(fieldSegments(onlyTable).map((segment) => segment.kind)).toEqual(["table"])
    expect(joinSegments(onlyTable, fieldSegments(onlyTable))).toEqual(onlyTable)
    const trailing: DocumentNode = { type: "doc", content: [levelTable(body("", "", "", "", "")), { type: "paragraph" }] }
    const segments = fieldSegments(trailing)
    expect(segments[1]).toMatchObject({ kind: "text" })
    expect(emptyText((segments[1] as Extract<FieldSegment, { kind: "text" }>).nodes)).toBe(true)
    expect(joinSegments(trailing, segments)).toEqual(trailing)
  })

  it("cambiar un texto no toca las tablas ni el otro texto", () => {
    const segments = fieldSegments(stored)
    const next = joinSegments(stored, changed(segments, 0, { kind: "text", nodes: [paragraph("Nuevo inicio")] }))
    expect(next.content![0]).toEqual(paragraph("Nuevo inicio"))
    expect(next.content![1]).toBe(stored.content![1])
    expect(next.content![2]).toBe(stored.content![2])
    expect(next.attrs).toEqual(stored.attrs)
  })

  it("cuenta las tablas anidadas en el texto para saber qué fila nueva corresponde a cada tabla", () => {
    const nested: DocumentNode = { type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem", content: [levelTable(body("", "", "", "", ""))] }] }, levelTable(body("", "", "", "", ""))] }
    expect(fieldSegments(nested)[1]).toMatchObject({ kind: "table", order: 1 })
  })
})

describe("el texto de una celda", () => {
  it("une los párrafos con saltos de línea", () => {
    const table = fieldSegments(stored)[1] as Extract<FieldSegment, { kind: "table" }>
    expect(cellText(table.node.content![3]!.content![0]!)).toBe("Primera línea\nSegunda línea")
  })

  it("una celda con formato no se lee como texto simple", () => {
    expect(cellText({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "A", marks: [{ type: "bold" }] }] }] })).toBeNull()
    expect(cellText({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto" } }] }] })).toBeNull()
  })

  it("escribe un párrafo por línea y conserva el formato del primer párrafo", () => {
    const written = withCellText(cell(""), "Uno\n\nTres")
    expect(written.attrs).toEqual(CELL_ATTRS)
    expect(written.content).toEqual([paragraph("Uno"), paragraph(""), paragraph("Tres")])
    expect(withCellText(cell("Algo"), "").content).toEqual([paragraph("")])
  })
})

describe("las columnas de la tabla", () => {
  it("nombra cada columna por su encabezado más bajo", () => {
    expect(columnNames(levelTable(body("", "", "", "", "")))).toEqual(["Resultados de aprendizaje de la asignatura", "ALTA (A)", "MEDIA (M)", "BAJA (B)", "Resultados que aportan al perfil"])
  })
})

describe("el nivel de contribución del punto 9", () => {
  const table = levelTable(body("R1", "x", "", "", "P1"), body("R2", "", "X", "", "P2"), body("R3", "", "", "✓", "P3"), body("R4", "", "", "", "P4"), body("R5", "x", "x", "X", "P5"), body("R6", "", "Bastante", "", "P6"))
  const rows = table.content!

  it("reconoce las columnas ALTA, MEDIA y BAJA bajo el encabezado agrupado", () => {
    expect(levelColumns("contribucion_perfil", table)).toEqual({ columns: [1, 2, 3], labels: ["ALTA (A)", "MEDIA (M)", "BAJA (B)"] })
  })

  it("solo en el campo del punto 9 y con esa forma de tabla", () => {
    expect(levelColumns("otro_campo", table)).toBeNull()
    const plain: DocumentNode = { type: "table", content: [row(header("A"), header("B")), body("", "")] }
    expect(levelColumns("contribucion_perfil", plain)).toBeNull()
  })

  it("lee la «X» o la «x» como la opción elegida, y avisa cuando hay varias", () => {
    const level = levelColumns("contribucion_perfil", table)!
    expect(rows.slice(2).map((item) => rowLevel(table, rows.indexOf(item), level))).toEqual([
      { kind: "chosen", index: 0 },
      { kind: "chosen", index: 1 },
      { kind: "chosen", index: 2 },
      { kind: "none" },
      { kind: "many" },
      { kind: "text" },
    ])
  })

  it("elegir escribe «X» en esa columna y vacía las otras dos", () => {
    const level = levelColumns("contribucion_perfil", table)!
    const next = withRowLevel(table, 6, level, 1)
    expect(next.content!.slice(0, 5).map((item) => cellText(item))).toEqual(["R5", "", "X", "", "P5"])
    expect(next.content![0]).toBe(rows[6]!.content![0])
    expect(next.content![4]).toBe(rows[6]!.content![4])
    expect(withRowLevel(table, 2, level, null).content!.map((item) => cellText(item))).toEqual(["R1", "", "", "", "P1"])
  })
})
