// @vitest-environment node
import { describe, expect, it } from "vitest"
import { officialDefinition } from "./officialTemplate"
import type { PhpRecord } from "./phpValues"
import { decodeContent, encodeElements, notationNames } from "./templateNotation"
import { asksForAnswer, careerResponse, fieldCarried, normalizeFieldDocument, pendingResponses, plainText, resolveDocument, TemplateValidationError } from "./templateRuntime"

const definition = officialDefinition()
const text = (value: string, attrs: PhpRecord = {}): PhpRecord => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
const cell = (id: string | null, kind = "texto", extra: PhpRecord = {}): PhpRecord => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind, options: [], value: null, ...(id ? { id } : {}), ...extra } }] }] })
const row = (...content: PhpRecord[]): PhpRecord => ({ type: "tableRow", content })
const unit = (...rows: PhpRecord[]): PhpRecord => ({
  type: "table",
  content: rows.length
    ? rows
    : [
        row(text("Unidad", { rowspan: 2, backgroundColor: "#DBE5F1", bold: true }), text("Nombre"), cell("nombre")),
        row(text("Horas"), cell("horas", "numero", { decimals: true, required: false })),
      ],
})
const space = (attrs: PhpRecord = {}): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: {}, table: unit(), ...attrs } }] }] })
const answerOf = (document: PhpRecord) => ((document.content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord
const normalized = (attrs: PhpRecord = {}) => answerOf(normalizeFieldDocument(space(attrs), definition))
const valueOf = (document: unknown) => answerOf(document as PhpRecord).value

function refusal(work: () => unknown): string[] {
  try {
    work()
  } catch (error) {
    if (error instanceof TemplateValidationError) return Object.values(error.errors).flat()
    throw error
  }
  return []
}

describe("the server keeps the grid of a table answer", () => {
  it("keeps merged cells, their look and what each one asks for, without any answer in the grid", () => {
    const { kind, value, table } = normalized({ table: unit(row(text("Unidad", { colspan: 2, backgroundColor: "#DBE5F1", bold: true, textAlign: "center" })), row(text("Nombre"), cell("nombre", "texto", { value: "colado", help: " Escriba  el nombre " }))) })
    const rows = (table as PhpRecord).content as PhpRecord[]
    expect([kind, value]).toEqual(["tabla", {}])
    expect((rows[0].content as PhpRecord[])[0].attrs).toMatchObject({ colspan: 2, rowspan: 1, backgroundColor: "#DBE5F1", bold: true, textAlign: "center" })
    expect((((rows[1].content as PhpRecord[])[1].content as PhpRecord[])[0].content as PhpRecord[])[0].attrs).toEqual({ kind: "texto", options: [], value: "", help: "Escriba el nombre", id: "nombre" })
  })

  it("refuses a grid that is not a table, rows that do not match, a table inside a cell and cells without their own key", () => {
    expect(refusal(() => normalized({ table: { type: "paragraph" } }))).toEqual(["Dibuje la tabla antes de guardarla."])
    expect(refusal(() => normalized({ table: unit(row(text("Uno"), text("Dos")), row(text("Tres"))) }))).toEqual(["Las filas deben cubrir el mismo ancho. Separe la combinación incompleta."])
    expect(refusal(() => normalized({ table: unit(row({ type: "tableCell", content: [unit()] })) }))).toEqual(["Cada celda de la tabla lleva solo texto o una respuesta."])
    expect(refusal(() => normalized({ table: unit(row(cell("una", "tabla", { value: {} }))) }))).toEqual(["Una celda no puede llevar otra tabla."])
    expect(refusal(() => normalized({ table: unit(row(cell("una"), cell("una"))) }))).toEqual(["Cada celda que llena el docente lleva su propia clave."])
    expect(refusal(() => normalized({ table: unit(row(cell(null))) }))).toEqual(["Cada celda que llena el docente lleva su propia clave."])
    expect(refusal(() => normalizeFieldDocument({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", table: unit() } }] }] }, definition))).toEqual(["Una respuesta de texto no lleva esa opción."])
  })

  it("goes to the Spanish JSON and comes back the same", () => {
    const document = normalizeFieldDocument(space(), definition)
    const written = JSON.parse(JSON.stringify(encodeElements(document.content as unknown[], notationNames([document])))) as unknown[]
    expect(normalizeFieldDocument({ type: "doc", content: decodeContent(written, "contenido") }, definition)).toEqual(document)
  })
})

describe("the server reads what the teacher fills in a table", () => {
  it("keeps only the cells of the grid that have an answer", () => {
    expect(normalized({ value: { nombre: "  Fundamentos ", horas: 0, otra: "sobra" } }).value).toEqual({ nombre: "Fundamentos", horas: 0 })
    expect(normalized({ value: { nombre: "", horas: null } }).value).toEqual({})
    expect(normalized({ value: [] }).value).toEqual({})
  })

  it("names the cell whose answer is wrong", () => {
    expect(refusal(() => normalized({ value: { horas: 1.234 } }))).toEqual(["«Horas»: Escriba un número desde 0, con hasta 2 decimales."])
    expect(refusal(() => normalized({ value: "texto" }))).toEqual(["Llene solo las celdas de la tabla."])
  })

  it("asks for the required cells, and for none when the question is optional", () => {
    expect(asksForAnswer(normalizeFieldDocument(space(), definition))).toBe(true)
    expect(pendingResponses(normalizeFieldDocument(space(), definition)).unanswered).toBe(1)
    expect(pendingResponses(normalizeFieldDocument(space({ value: { horas: 2 } }), definition)).unanswered).toBe(1)
    expect(pendingResponses(normalizeFieldDocument(space({ value: { nombre: "Uno" } }), definition)).unanswered).toBe(0)
    expect(pendingResponses(normalizeFieldDocument(space({ required: false, value: { horas: 2 } }), definition)).unanswered).toBe(0)
  })

  it("saves the answers against the template and refuses a changed grid", () => {
    const template = space()
    expect(valueOf(careerResponse(template, space({ value: { nombre: "Uno", horas: 2.5 } }), definition))).toEqual({ nombre: "Uno", horas: 2.5 })
    const other = space({ table: unit(row(text("Otra"), cell("nombre"))), value: { nombre: "Uno" } })
    expect(valueOf(careerResponse(template, other, definition))).toEqual({})
  })

  it("carries to a new grid the cells that are still there", () => {
    const held = space({ table: unit(row(text("Nombre"), cell("nombre")), row(text("Horas"), cell("horas", "numero", { decimals: true })), row(text("Nota"), cell("nota"))), value: { nombre: "Uno", horas: 2.5, nota: "se va" } })
    const next = space({ table: unit(row(text("Nombre de la unidad"), cell("nombre")), row(text("Horas"), cell("horas", "numero"))) })
    expect(valueOf(fieldCarried(next, held, definition))).toEqual({ nombre: "Uno" })
    expect(answerOf(fieldCarried(next, held, definition) as PhpRecord).table).toEqual(answerOf(normalizeFieldDocument(next, definition)).table)
  })
})

describe("a table answer in the document", () => {
  it("prints the grid with each answer in its cell", () => {
    const resolved = resolveDocument(normalizeFieldDocument(space({ value: { nombre: "Fundamentos", horas: 12.5 } }), definition), {}, definition)
    const [table] = resolved.content as PhpRecord[]
    expect([table.type, (resolved.content as unknown[]).length]).toEqual(["table", 1])
    const rows = (table.content as PhpRecord[]).map((line) => (line.content as PhpRecord[]).map((part) => plainText(part, definition)))
    expect(rows).toEqual([["Unidad", "Nombre", "Fundamentos"], ["Horas", "12,5"]])
  })

  it("reads as text row by row", () => {
    expect(plainText(normalizeFieldDocument(space({ value: { nombre: "Fundamentos" } }), definition), definition)).toBe("Unidad | Nombre | Fundamentos\nHoras")
  })
})

describe("a row of the table that repeats", () => {
  const books = (repeat: unknown = { id: "fila_libros", name: "  libro  nuevo ", min: 1, max: 3 }, extra: PhpRecord = {}) =>
    unit(row(text("Autor"), text("Año")), { ...row({ ...cell("autor"), ...extra }, cell("anio", "numero", { required: false })), attrs: { repeat } })
  const rowOf = (attrs: PhpRecord) => ((attrs.table as PhpRecord).content as PhpRecord[])[1]

  it("keeps the key, the name and how many, and nothing else on the other rows", () => {
    const kept = normalized({ table: books() })
    expect(rowOf(kept).attrs).toEqual({ repeat: { id: "fila_libros", name: "libro nuevo", min: 1, max: 3 } })
    expect(((kept.table as PhpRecord).content as PhpRecord[])[0]).not.toHaveProperty("attrs")
    expect(rowOf(normalized({ table: books({ id: "fila_libros", name: " ", otro: 1 }) })).attrs).toEqual({ repeat: { id: "fila_libros" } })
  })

  it("refuses a row without a key or with another one's, wrong limits and cells merged with the row below", () => {
    expect(refusal(() => normalized({ table: books({ id: "" }) }))).toEqual(["Cada fila que se repite lleva su propia clave."])
    expect(refusal(() => normalized({ table: books({ id: "autor" }) }))).toEqual(["Cada celda que llena el docente lleva su propia clave."])
    expect(refusal(() => normalized({ table: books({ id: "fila", min: 0 }) }))).toEqual(["Cuántas filas agregar va de 1 a 100."])
    expect(refusal(() => normalized({ table: books({ id: "fila", min: 4, max: 2 }) }))).toEqual(["El mínimo de filas no puede superar el máximo."])
    expect(refusal(() => normalized({ table: books({ id: "fila", name: "x".repeat(41) }) }))).toEqual(["Escriba el nombre de la fila con hasta 40 caracteres."])
    const merged = unit({ ...row(text("Uno", { rowspan: 2 }), cell("a")), attrs: { repeat: { id: "fila" } } }, row(cell("b")))
    expect(refusal(() => normalized({ table: merged }))).toEqual(["Una fila que se repite no puede tener celdas combinadas con las de abajo."])
  })

  it("keeps the rows the teacher adds, also a blank one between two, and drops them when all are blank", () => {
    const value = { fila_libros: [{ autor: "Uno", anio: 1994, otra: "x" }, {}, { autor: "Tres" }], autor: "suelto" }
    expect(normalized({ table: books(), value }).value).toEqual({ fila_libros: [{ autor: "Uno", anio: 1994 }, {}, { autor: "Tres" }] })
    expect(normalized({ table: books(), value: { fila_libros: [{}, { autor: "" }] } }).value).toEqual({})
    expect(refusal(() => normalized({ table: books(), value: { fila_libros: [{}, {}, {}, { autor: "Cuatro" }] } }))).toEqual(["Deje como máximo 3 filas de «libro nuevo»."])
    expect(refusal(() => normalized({ table: books(), value: { fila_libros: [{ anio: 2.5 }] } }))).toEqual(["«Año»: Escriba un número entero desde 0."])
  })

  it("asks for each required cell of the rows it needs", () => {
    const pending = (value: unknown) => pendingResponses(normalizeFieldDocument(space({ table: books({ id: "fila", min: 2 }), value }), definition)).unanswered
    expect(pending({})).toBe(1)
    expect(pending({ fila: [{ anio: 1994 }] })).toBe(2)
    expect(pending({ fila: [{ autor: "Uno" }, { autor: "Dos" }, {}] })).toBe(0)
  })

  it("prints one row per book", () => {
    const resolved = resolveDocument(normalizeFieldDocument(space({ table: books(), value: { fila_libros: [{ autor: "Uno", anio: 1994 }, {}, { autor: "Tres" }] } }), definition), {}, definition)
    const rows = ((resolved.content as PhpRecord[])[0].content as PhpRecord[]).map((line) => (line.content as PhpRecord[]).map((part) => plainText(part, definition)))
    expect(rows).toEqual([["Autor", "Año"], ["Uno", "1994"], ["Tres", ""]])
  })

  it("keeps what was written when a row starts or stops repeating", () => {
    const once = unit(row(text("Autor"), text("Año")), row(cell("autor"), cell("anio", "numero")))
    expect(valueOf(fieldCarried(space({ table: books() }), space({ table: once, value: { autor: "Uno", anio: 1994 } }), definition))).toEqual({ fila_libros: [{ autor: "Uno", anio: 1994 }] })
    expect(valueOf(fieldCarried(space({ table: once }), space({ table: books(), value: { fila_libros: [{ autor: "Uno" }, { autor: "Dos" }] } }), definition))).toEqual({ autor: "Uno" })
    expect(valueOf(fieldCarried(space({ table: books({ id: "fila_libros", max: 5 }) }), space({ table: books(), value: { fila_libros: [{ autor: "Uno" }, { autor: "Dos" }] } }), definition))).toEqual({ fila_libros: [{ autor: "Uno" }, { autor: "Dos" }] })
  })
})
