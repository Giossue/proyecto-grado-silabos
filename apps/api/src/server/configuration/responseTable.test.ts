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
    expect(refusal(() => normalized({ value: "texto" }))).toEqual(["Complete solo las celdas de la tabla."])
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
  const books = (repeat: unknown = { id: "fila_libros" }, extra: PhpRecord = {}) =>
    unit(row(text("Autor"), text("Año")), { ...row({ ...cell("autor"), ...extra }, cell("anio", "numero", { required: false })), attrs: { repeat } })
  const rowOf = (attrs: PhpRecord) => ((attrs.table as PhpRecord).content as PhpRecord[])[1]

  it("keeps the key of the row, and nothing else on it or on the others", () => {
    const kept = normalized({ table: books({ id: "fila_libros", otro: 1 }) })
    expect(rowOf(kept).attrs).toEqual({ repeat: { id: "fila_libros" } })
    expect(((kept.table as PhpRecord).content as PhpRecord[])[0]).not.toHaveProperty("attrs")
    expect(rowOf(normalized({ table: books({ id: "fila_libros", library: true }) })).attrs).toEqual({ repeat: { id: "fila_libros", library: true } })
    expect(rowOf(normalized({ table: books({ id: "fila_libros", library: "si" }) })).attrs).toEqual({ repeat: { id: "fila_libros" } })
  })

  it("refuses a row without a key or with another one's, and cells merged with the row below", () => {
    expect(refusal(() => normalized({ table: books({ id: "" }) }))).toEqual(["Cada fila que se repite lleva su propia clave."])
    expect(refusal(() => normalized({ table: books({ id: "autor" }) }))).toEqual(["Cada celda que llena el docente lleva su propia clave."])
    const merged = unit({ ...row(text("Uno", { rowspan: 2 }), cell("a")), attrs: { repeat: { id: "fila" } } }, row(cell("b")))
    expect(refusal(() => normalized({ table: merged }))).toEqual(["Una fila que se repite no puede tener celdas combinadas con las de abajo."])
  })

  it("keeps the rows the teacher adds, also a blank one between two, and drops them when all are blank", () => {
    const value = { fila_libros: [{ autor: "Uno", anio: 1994, otra: "x" }, {}, { autor: "Tres" }], autor: "suelto" }
    expect(normalized({ table: books(), value }).value).toEqual({ fila_libros: [{ autor: "Uno", anio: 1994 }, {}, { autor: "Tres" }] })
    expect(normalized({ table: books(), value: { fila_libros: [{}, { autor: "" }] } }).value).toEqual({})
    expect(refusal(() => normalized({ table: books(), value: { fila_libros: Array.from({ length: 101 }, () => ({ autor: "Uno" })) } }))).toEqual(["Deje como máximo 100 filas."])
    expect(refusal(() => normalized({ table: books(), value: { fila_libros: [{ anio: 2.5 }] } }))).toEqual(["«Año»: Escriba un número entero desde 0."])
  })

  it("keeps the cells that the teacher joins with the one above, if the template lets it", () => {
    const table = books(undefined, cell("autor", "texto", { joinable: true }))
    const value = { fila_libros: [{ autor: "Uno" }, { anio: 1994, "+unidas": ["autor", "anio", "otra"] }] }
    expect(normalized({ table, value }).value).toEqual({ fila_libros: [{ autor: "Uno" }, { anio: 1994, "+unidas": ["autor"] }] })
    expect(normalized({ table: books(), value }).value).toEqual({ fila_libros: [{ autor: "Uno" }, { anio: 1994 }] })
    expect(normalized({ table, value: { fila_libros: [{}, { "+unidas": ["autor"] }] } }).value).toEqual({})
    const held = space({ table, value })
    expect(valueOf(fieldCarried(space({ table }), held, definition))).toEqual({ fila_libros: [{ autor: "Uno" }, { anio: 1994, "+unidas": ["autor"] }] })
    expect(refusal(() => normalized({ table: books(undefined, cell("autor", "texto", { joinable: "si" })) }))).toEqual(["Indique si la celda se puede unir con la de arriba."])
    expect(refusal(() => normalized({ table: books(undefined, cell("autor", "numero", { joinable: true })) }))).toEqual(["Una respuesta de número no lleva esa opción."])
  })

  it("asks for each required cell of the first row and of the ones with something written", () => {
    const pending = (value: unknown) => pendingResponses(normalizeFieldDocument(space({ table: books({ id: "fila" }), value }), definition)).unanswered
    expect(pending({})).toBe(1)
    expect(pending({ fila: [{}, { anio: 1994 }] })).toBe(2)
    expect(pending({ fila: [{ autor: "Uno" }, {}] })).toBe(0)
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
  })
})

const auto = (attrs: PhpRecord): PhpRecord => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "auto", attrs }] }] })
const units = (repeat: unknown = { id: "tabla_unidades" }, goal: unknown = "horas_docencia"): PhpRecord => ({
  ...unit(
    row(text("Unidad No."), auto({ kind: "numero" }), cell("nombre")),
    row(text("Semana"), text("ACD"), text("Nota")),
    { ...row(auto({ kind: "numero" }), cell("horas", "numero", { decimals: true }), cell("nota", "texto", { required: false })), attrs: { repeat: { id: "fila_semanas" } } },
    row(text("Total"), auto({ kind: "suma", goal }), text("horas")),
  ),
  ...(repeat === null ? {} : { attrs: { repeat } }),
})
const twoUnits = { tabla_unidades: [{ nombre: "Uno", fila_semanas: [{ horas: 1.5 }, { horas: 2 }] }, { nombre: "Dos", fila_semanas: [{ horas: 4 }] }] }
const printed = (document: PhpRecord) =>
  (document.content as PhpRecord[]).map((node) => (node.type === "table" ? (node.content as PhpRecord[]).map((line) => (line.content as PhpRecord[]).map((part) => plainText(part, definition))) : node.type))

describe("a cell of the table that fills itself", () => {
  it("keeps what it shows and, in a sum, what it must reach", () => {
    const kept = normalized({ table: units() }).table as PhpRecord
    const autos = JSON.stringify(kept).match(/\{"type":"auto","attrs":\{[^}]*\}\}/g)
    expect(autos).toEqual(['{"type":"auto","attrs":{"kind":"numero"}}', '{"type":"auto","attrs":{"kind":"numero"}}', '{"type":"auto","attrs":{"kind":"suma","goal":"horas_docencia"}}'])
    expect(JSON.stringify(normalized({ table: units(null, null) }).table)).toContain('{"type":"auto","attrs":{"kind":"suma"}}')
  })

  it("keeps the cells that a sum adds, and refuses wrong ones or a repeated key", () => {
    const sum = { kind: "suma", id: "suma_horas", refs: [{ cells: ["a", "b"], otra: 1 }, { cells: ["c"] }], goal: "horas_practicas" }
    const total = (...autos: PhpRecord[]) => unit(row(cell("a", "numero"), cell("b", "numero"), cell("c", "numero")), row(...[0, 1, 2].map((index) => (autos[index] ? auto(autos[index]) : text("x")))))
    const kept = (normalized({ table: total(sum) }).table as PhpRecord).content as PhpRecord[]
    expect((((((kept[1].content as PhpRecord[])[0].content as PhpRecord[])[0].content) as PhpRecord[])[0]).attrs).toEqual({ kind: "suma", id: "suma_horas", refs: [{ cells: ["a", "b"] }, { cells: ["c"] }], goal: "horas_practicas" })
    expect(refusal(() => normalized({ table: total({ ...sum, refs: [] }) }))).toEqual(["Elija las celdas que suma la fórmula."])
    expect(refusal(() => normalized({ table: total({ ...sum, refs: [{ cells: ["A-1"] }] }) }))).toEqual(["Elija las celdas que suma la fórmula."])
    expect(refusal(() => normalized({ table: total({ ...sum, id: "A 1" }) }))).toEqual(["Cada suma lleva su propia clave."])
    expect(refusal(() => normalized({ table: total(sum, sum) }))).toEqual(["Cada celda que llena el docente lleva su propia clave."])
    const resolved = resolveDocument(normalizeFieldDocument(space({ table: total(sum), value: { a: 1, b: 2, c: 4 } }), definition), {}, definition)
    expect(printed(resolved)).toEqual([[["1", "2", "4"], ["7", "x", "x"]]])
  })

  it("keeps the goal of any system datum", () => {
    const table = normalized({ table: { ...units(), content: (units().content as PhpRecord[]).map((line, index) => (index === 3 ? row(text("Total"), auto({ kind: "suma", goal: "creditos_asignatura" }), text("horas")) : line)) } }).table as PhpRecord
    expect(JSON.stringify(table)).toContain('{"type":"auto","attrs":{"kind":"suma","goal":"creditos_asignatura"}}')
  })

  it("keeps the validation of a formula and refuses one that is not complete", () => {
    const withCheck = (check: unknown) => unit(row(cell("a", "numero"), cell("b", "numero")), row(auto({ kind: "suma", check }), text("x")))
    const kept = (check: unknown) => JSON.stringify(normalized({ table: withCheck(check) }).table)
    expect(kept({ op: "al_menos", target: { kind: "numero", value: 2.5 }, shown: true })).toContain('"check":{"op":"al_menos","target":{"kind":"numero","value":2.5},"shown":true}')
    expect(kept({ op: "igual", target: { kind: "dato", key: "horas_docencia" }, shown: false })).toContain('"check":{"op":"igual","target":{"kind":"dato","key":"horas_docencia"},"shown":false}')
    expect(kept({ op: "como_maximo", target: { kind: "celda", id: "a" }, shown: true })).toContain('"target":{"kind":"celda","id":"a"}')
    for (const wrong of [{ op: "mas", target: { kind: "numero", value: 1 } }, { op: "igual", target: { kind: "numero", value: "1" } }, { op: "igual", target: { kind: "dato", key: "A 1" } }, { op: "igual" }]) {
      expect(refusal(() => normalized({ table: withCheck(wrong) }))).toEqual(["Complete la validación de la fórmula: cómo se compara y con qué."])
    }
  })

  it("refuses one that is not known, a goal that is not a key, and one outside a table the teacher fills", () => {
    expect(refusal(() => normalized({ table: unit(row(auto({ kind: "otra" }), cell("a"))) }))).toEqual(["Elija el contenido de la celda automática."])
    expect(refusal(() => normalized({ table: units(null, "A 1") }))).toEqual(["Elija a qué dato debe llegar la suma."])
    expect(refusal(() => normalizeFieldDocument({ type: "doc", content: [{ type: "paragraph", content: [{ type: "auto", attrs: { kind: "numero" } }] }] }, definition))).toEqual(["El diseño contiene un elemento no permitido."])
  })
})

describe("a table that repeats", () => {
  it("keeps its key, and refuses a table without one or with the key of a cell", () => {
    expect((normalized({ table: units() }).table as PhpRecord).attrs).toEqual({ repeat: { id: "tabla_unidades" } })
    expect(normalized({ table: units(null) }).table).not.toHaveProperty("attrs")
    expect(refusal(() => normalized({ table: units({ id: "" }) }))).toEqual(["La tabla que se repite lleva su propia clave."])
    expect(refusal(() => normalized({ table: units({ id: "nombre" }) }))).toEqual(["Cada celda que llena el docente lleva su propia clave."])
  })

  it("keeps the tables the teacher adds with their rows, up to 30", () => {
    expect(normalized({ table: units(), value: { ...twoUnits, nombre: "suelto" } }).value).toEqual(twoUnits)
    expect(normalized({ table: units(), value: { tabla_unidades: [{}, { fila_semanas: [{}] }] } }).value).toEqual({})
    expect(normalized({ table: units(), value: { tabla_unidades: [{}, { nombre: "Dos", otra: 1 }] } }).value).toEqual({ tabla_unidades: [{}, { nombre: "Dos" }] })
    expect(refusal(() => normalized({ table: units(), value: { tabla_unidades: Array.from({ length: 31 }, () => ({ nombre: "Uno" })) } }))).toEqual(["Deje como máximo 30 tablas."])
    expect(refusal(() => normalized({ table: units(), value: { tabla_unidades: [{ fila_semanas: [{ horas: "x" }] }] } }))).toEqual(["«ACD»: Escriba un número desde 0, con hasta 2 decimales."])
  })

  it("prints one table per unit, with its numbers and its sum", () => {
    const resolved = resolveDocument(normalizeFieldDocument(space({ table: units(), value: twoUnits }), definition), {}, definition)
    expect(printed(resolved)).toEqual([
      [["Unidad No.", "1", "Uno"], ["Semana", "ACD", "Nota"], ["1", "1,5", ""], ["2", "2", ""], ["Total", "3,5", "horas"]],
      "paragraph",
      [["Unidad No.", "2", "Dos"], ["Semana", "ACD", "Nota"], ["3", "4", ""], ["Total", "4", "horas"]],
    ])
  })

  it("keeps what was written when the table starts or stops repeating", () => {
    const one = { nombre: "Uno", fila_semanas: [{ horas: 1.5 }, { horas: 2 }] }
    expect(valueOf(fieldCarried(space({ table: units() }), space({ table: units(null), value: one }), definition))).toEqual({ tabla_unidades: [one] })
    expect(valueOf(fieldCarried(space({ table: units(null) }), space({ table: units(), value: twoUnits }), definition))).toEqual(one)
    expect(valueOf(fieldCarried(space({ table: units() }), space({ table: units(), value: twoUnits }), definition))).toEqual(twoUnits)
    const single = (attrs?: PhpRecord) => ({ ...unit(row(text("Semana"), cell("horas", "numero", { decimals: true }))), ...(attrs ? { attrs } : {}) })
    expect(valueOf(fieldCarried(space({ table: single() }), space({ table: units(), value: twoUnits }), definition))).toEqual({ horas: 1.5 })
    expect(valueOf(fieldCarried(space({ table: single({ repeat: { id: "tabla_unidades" } }) }), space({ table: units(), value: twoUnits }), definition))).toEqual({ tabla_unidades: [{ horas: 1.5 }, { horas: 4 }] })
  })

  it("goes to the Spanish JSON and comes back the same", () => {
    const document = normalizeFieldDocument(space({ table: units() }), definition)
    const written = JSON.parse(JSON.stringify(encodeElements(document.content as unknown[], notationNames([document])))) as unknown[]
    expect(normalizeFieldDocument({ type: "doc", content: decodeContent(written, "contenido") }, definition)).toEqual(document)
  })
})
