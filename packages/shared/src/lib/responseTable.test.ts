import { describe, expect, it } from "vitest"
import { pendingCells, RESPONSE_KINDS, responseAnswered, responseAttrs, responseLines, responseSettingNames, TABLE_KIND, emptyResponse } from "./responseKinds"
import { cellName, columnName, filledTables, tableChecks, MARK_DISPLAY, MARK_OPTION, marksWith, placedCells, tableCopies, tableResponses } from "./responseTable"
import type { DocumentNode } from "./templateDocument"

const text = (value: string, attrs: DocumentNode["attrs"] = {}): DocumentNode => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: value ? [{ type: "text", text: value }] : [] }] })
const answer = (id: string, kind = "texto", extra: Record<string, unknown> = {}): DocumentNode => ({
  type: "tableCell",
  content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind, options: [], value: null, id, ...extra } as never }] }],
})
const row = (...content: DocumentNode[]): DocumentNode => ({ type: "tableRow", content })

const unit: DocumentNode = {
  type: "table",
  content: [
    row(text("Unidad No.", { rowspan: 2 }), text("Nombre de la unidad", { colspan: 2 }), answer("nombre")),
    row(text("Resultados", { colspan: 2 }), answer("resultado", "texto", { required: false })),
    row(text("Contenidos"), text("ACD"), text("APE"), text("Evaluación")),
    row(answer("contenidos"), answer("acd", "numero", { decimals: true }), answer("ape", "numero"), answer("evaluacion")),
  ],
}
const question = (value: unknown, extra: Record<string, unknown> = {}) => responseAttrs({ type: "response", attrs: { kind: TABLE_KIND, options: [], value: value as never, table: unit as never, ...extra } })

describe("celdas que se marcan con X", () => {
  const mark = (id: string) => answer(id, "una", { options: [MARK_OPTION], display: MARK_DISPLAY })
  const level: DocumentNode = {
    type: "table",
    content: [row(text("Resultado"), text("ALTA"), text("MEDIA"), text("Perfil"), text("SÍ")), { ...row(answer("resultado"), mark("alta"), mark("media"), answer("perfil"), mark("si")), attrs: { repeat: { id: "fila" } } }],
  }
  const marked = (value: unknown) => responseAttrs({ type: "response", attrs: { kind: TABLE_KIND, options: [], value: value as never, table: level as never } })

  it("las que van seguidas en una fila son una sola elección", () => {
    const line = level.content![1]!
    expect(marksWith(line, "alta")).toEqual(["alta", "media"])
    expect(marksWith(line, "media")).toEqual(["alta", "media"])
    expect(marksWith(line, "si")).toEqual(["si"])
    expect(marksWith(line, "resultado")).toEqual([])
  })

  it("con una marcada ya no falta ninguna de ese grupo", () => {
    const missing = (line: Record<string, unknown>) => pendingCells(marked({ fila: [line] })).map(({ id }) => id)
    expect(missing({ resultado: "Comprende", perfil: "Crear", si: "x" })).toEqual(["alta", "media"])
    expect(missing({ resultado: "Comprende", perfil: "Crear", media: "x" })).toEqual(["si"])
    expect(missing({ resultado: "Comprende", perfil: "Crear", media: "x", si: "x" })).toEqual([])
  })

  it("se imprime la X en su columna", () => {
    expect(responseLines(marked({ fila: [{ resultado: "Comprende", media: "x", perfil: "Crear" }] }))).toEqual(["Resultado | ALTA | MEDIA | Perfil | SÍ", "Comprende | X | Crear"])
    expect(responseAttrs(level.content![1]!.content![1]!.content![0]!.content![0]!).display).toBe(MARK_DISPLAY)
  })
})

describe("una respuesta «Tabla»", () => {
  it("es un tipo más, con su cuadrícula como ajuste y sin nada contestado al empezar", () => {
    expect(RESPONSE_KINDS[TABLE_KIND]!.label).toBe("Tabla")
    expect(responseSettingNames(TABLE_KIND)).toEqual(["required", "help", "table"])
    expect(emptyResponse(TABLE_KIND, [], { table: unit }).attrs).toEqual({ kind: "tabla", options: [], value: {}, table: unit })
    expect(emptyResponse(TABLE_KIND, [], { table: { type: "paragraph" } }).attrs).not.toHaveProperty("table")
    expect(emptyResponse("texto", [], { table: unit }).attrs).not.toHaveProperty("table")
  })

  it("está contestada cuando alguna celda lo está", () => {
    expect(responseAnswered(question({}))).toBe(false)
    expect(responseAnswered(question(null))).toBe(false)
    expect(responseAnswered(question({ acd: 0 }))).toBe(true)
  })

  it("le faltan las celdas obligatorias sin llenar, y ninguna si la pregunta es opcional", () => {
    expect(pendingCells(question({ nombre: "Fundamentos", acd: 0 })).map((cell) => cell.id)).toEqual(["contenidos", "ape", "evaluacion"])
    expect(pendingCells(question({}, { required: false }))).toEqual([])
    expect(pendingCells(responseAttrs({ type: "response", attrs: { kind: "texto", options: [], value: "" } }))).toEqual([])
  })

  it("se lee fila por fila, con cada respuesta en su celda", () => {
    expect(responseLines(question({ nombre: "Fundamentos", contenidos: "Números", acd: 12.5 }))).toEqual([
      "Unidad No. | Nombre de la unidad | Fundamentos",
      "Resultados",
      "Contenidos | ACD | APE | Evaluación",
      "Números | 12,5",
    ])
    expect(responseLines(question({}))).toEqual([])
  })
})

describe("la cuadrícula de una tabla", () => {
  it("ubica cada celda contando las combinadas", () => {
    expect(placedCells(unit).map(({ row: y, column, rowspan, colspan }) => [y, column, rowspan, colspan])).toEqual([
      [0, 0, 2, 1], [0, 1, 1, 2], [0, 3, 1, 1],
      [1, 1, 1, 2], [1, 3, 1, 1],
      [2, 0, 1, 1], [2, 1, 1, 1], [2, 2, 1, 1], [2, 3, 1, 1],
      [3, 0, 1, 1], [3, 1, 1, 1], [3, 2, 1, 1], [3, 3, 1, 1],
    ])
  })

  it("una celda se llama como el texto de su izquierda o, si no hay, el de arriba", () => {
    expect(["nombre", "resultado", "contenidos", "acd", "evaluacion", "otra"].map((id) => cellName(unit, id))).toEqual(["Nombre de la unidad", "Resultados", "Contenidos", "ACD", "Evaluación", ""])
  })

  it("una celda combinada que abarca varias filas da su nombre solo si no hay otro arriba", () => {
    const table: DocumentNode = { type: "table", content: [row(text("Básica", { rowspan: 2 }), text("Autor")), row(answer("autor"))] }
    expect(cellName(table, "autor")).toBe("Autor")
    expect(cellName({ ...table, content: [row(text("Básica", { rowspan: 2 }), answer("uno")), row(answer("dos"))] }, "dos")).toBe("Básica")
  })

  it("una columna se llama como el texto de arriba, aunque haya otro a la izquierda", () => {
    const table: DocumentNode = { type: "table", content: [row(text("Tipo"), text("Autor")), row(text("Básica"), answer("autor"))] }
    expect([cellName(table, "autor"), columnName(table, "autor"), columnName(table, "otra")]).toEqual(["Básica", "Autor", ""])
  })

  it("pone cada respuesta en su celda sin tocar el diseño", () => {
    const before = JSON.stringify(unit)
    expect(tableResponses(filledTables(unit, { acd: 3 })[0]!).map((response) => [response.attrs!.id, response.attrs!.value])).toEqual([["nombre", null], ["resultado", null], ["contenidos", null], ["acd", 3], ["ape", null], ["evaluacion", null]])
    expect(JSON.stringify(unit)).toBe(before)
  })
})

describe("una fila que se repite", () => {
  const books: DocumentNode = {
    type: "table",
    content: [
      row(text("Básica", { rowspan: 3 }), text("Autor"), text("Año")),
      { ...row(answer("autor"), answer("anio", "numero", { required: false })), attrs: { repeat: { id: "fila_libros" } } },
      row(text("Total"), answer("total", "numero")),
    ],
  }
  const asked = (value: unknown) => responseAttrs({ type: "response", attrs: { kind: TABLE_KIND, options: [], value: value as never, table: books as never } })
  const linesOf = (table: DocumentNode, value: unknown) => tableCopies(table, value)[0]!.lines
  const spans = (table: DocumentNode) => table.content!.map((line) => line.content!.map((cell) => cell.attrs?.rowspan ?? 1))

  it("se llena cuantas veces haga falta, y la celda combinada que la cubre crece con ella", () => {
    expect(linesOf(books, {}).map(({ repeat, index }) => [repeat?.id ?? null, index])).toEqual([[null, 0], ["fila_libros", 0], [null, 0]])
    const three = linesOf(books, { fila_libros: [{ autor: "Uno" }, {}, { autor: "Tres" }] })
    expect(three.map(({ answers }) => answers.autor ?? null)).toEqual([null, "Uno", null, "Tres", null])
    expect(three[0]!.row.content![0]!.attrs!.rowspan).toBe(5)
  })

  it("imprime solo las filas escritas, o una en blanco si no hay ninguna", () => {
    const printed = filledTables(books, { fila_libros: [{ autor: "Uno", anio: 1994 }, {}, { autor: "Tres" }], total: 2 })[0]!
    expect(responseLines(asked({ fila_libros: [{ autor: "Uno", anio: 1994 }, {}, { autor: "Tres" }], total: 2 }))).toEqual(["Básica | Autor | Año", "Uno | 1994", "Tres", "Total | 2"])
    expect(spans(printed)).toEqual([[4, 1, 1], [1, 1], [1, 1], [1, 1]])
    expect(printed.content!.some((line) => line.attrs?.repeat)).toBe(false)
    expect(filledTables(books, {})[0]!.content).toHaveLength(3)
  })

  it("pide lo obligatorio de la primera fila y de las que tengan algo escrito", () => {
    const missing = (value: unknown) => pendingCells(asked(value)).map((cell) => cell.id)
    expect(missing({})).toEqual(["autor", "total"])
    expect(missing({ fila_libros: [{ autor: "Uno" }, { autor: "Dos" }, {}, { anio: 1994 }], total: 2 })).toEqual(["autor"])
    expect(missing({ fila_libros: [{ autor: "Uno" }, { autor: "Dos" }], total: 0 })).toEqual([])
  })

  it("filas en blanco no cuentan como contestada", () => {
    expect(responseAnswered(asked({ fila_libros: [{}, {}] }))).toBe(false)
    expect(responseAnswered(asked({ fila_libros: [[], []] }))).toBe(false)
    expect(responseAnswered(asked({ fila_libros: [{}, { autor: "Uno" }] }))).toBe(true)
    expect(responseAnswered(asked({ varias: ["o1"] }))).toBe(true)
  })
})

const auto = (kind: string, extra: Record<string, unknown> = {}, attrs: DocumentNode["attrs"] = {}): DocumentNode => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: [{ type: "auto", attrs: { kind, ...extra } as never }] }] })
const weeks: DocumentNode = {
  type: "table",
  attrs: { repeat: { id: "tabla_unidades" } },
  content: [
    row(text("Unidad No."), auto("numero"), answer("nombre")),
    row(text("Semana"), text("ACD"), text("APE")),
    { ...row(auto("numero"), answer("acd", "numero", { decimals: true }), answer("ape", "numero", { required: false })), attrs: { repeat: { id: "fila_semanas" } } },
    row(text("Total"), auto("suma", { goal: "horas_docencia" }), auto("suma", { goal: "horas_practicas" })),
  ],
}
const twoUnits = {
  tabla_unidades: [
    { nombre: "Uno", fila_semanas: [{ acd: 1.1, ape: 2 }, {}, { acd: 2.2 }] },
    { nombre: "Dos", fila_semanas: [{ acd: 4 }] },
  ],
}
const asUnits = (value: unknown) => responseAttrs({ type: "response", attrs: { kind: TABLE_KIND, options: [], value: value as never, table: weeks as never } })

describe("una celda que se llena sola", () => {
  it("numera las tablas, numera las filas de corrido y suma los números de arriba", () => {
    expect(responseLines(asUnits(twoUnits))).toEqual([
      "Unidad No. | 1 | Uno", "Semana | ACD | APE", "1 | 1,1 | 2", "2 | 2,2", "Total | 3,3 | 2",
      "Unidad No. | 2 | Dos", "Semana | ACD | APE", "3 | 4", "Total | 4",
    ])
  })

  it("sin celdas elegidas suma los números de arriba en su columna, y no pone nada si no hay", () => {
    const table: DocumentNode = { type: "table", content: [row(answer("a", "numero"), answer("b", "numero")), row(auto("suma"), text("")), row(answer("c", "numero"), text("")), row(auto("suma", {}, { colspan: 2 }))] }
    const lines = (value: unknown) => responseLines(responseAttrs({ type: "response", attrs: { kind: TABLE_KIND, options: [], value: value as never, table: table as never } }))
    expect(lines({ a: 1, b: 10, c: 100 })).toEqual(["1 | 10", "1", "100", "111"])
    expect(lines({ c: 5 })).toEqual(["5", "5"])
  })

  it("no cuenta como una celda del docente", () => {
    expect(pendingCells(asUnits({ tabla_unidades: [{ nombre: "Uno" }] })).map((cell) => cell.id)).toEqual(["acd"])
    expect(responseAnswered(asUnits({}))).toBe(false)
  })

  it("compara cada suma con lo que debe llegar, juntando todas las tablas", () => {
    expect(tableChecks(weeks, twoUnits, { horas_docencia: "8", horas_practicas: "2" })).toEqual([
      { label: "ACD", op: "igual", used: 7.3, target: 8, shown: true, met: false },
      { label: "APE", op: "igual", used: 2, target: 2, shown: true, met: true },
    ])
    expect(tableChecks(weeks, {}, {}).map(({ used }) => used)).toEqual([0, 0])
    expect(tableChecks(unit, {}, {})).toEqual([])
  })

  it("la validación de una fórmula compara su total con un dato, un número u otra celda; lo de «Debe llegar a» se lee como igual a ese dato y se muestra arriba", () => {
    const checked: DocumentNode = {
      ...weeks,
      content: [
        ...weeks.content!.slice(0, 3),
        row(
          text("Total"),
          auto("suma", { goal: "horas_docencia" }),
          auto("suma", { check: { op: "al_menos", target: { kind: "numero", value: 5 }, shown: false } }),
        ),
        row(text("Tope"), auto("suma", { refs: [{ cells: ["acd"] }], check: { op: "como_maximo", target: { kind: "celda", id: "acd" }, shown: true } }), text("")),
      ],
    }
    expect(tableChecks(checked, twoUnits, { horas_docencia: "7,3" })).toEqual([
      { label: "ACD", op: "igual", used: 7.3, target: 7.3, shown: true, met: true },
      { label: "APE", op: "al_menos", used: 2, target: 5, shown: false, met: false },
      { label: "ACD", op: "como_maximo", used: 7.3, target: 7.3, shown: true, met: true },
    ])
    expect(tableChecks(checked, twoUnits, {})[0]).toMatchObject({ target: null, met: null })
  })

  it("la meta es cualquier dato del sistema y su nombre en la barra es el título de su columna", () => {
    const named: DocumentNode = {
      ...weeks,
      content: [...weeks.content!.slice(0, 3), row(text("Total"), auto("suma", { goal: "creditos_asignatura" }), auto("suma", { goal: "semanas_periodo" }))],
    }
    expect(tableChecks(named, twoUnits, { creditos_asignatura: "3", semanas_periodo: "16" }).map(({ label, target }) => [label, target])).toEqual([["ACD", 3], ["APE", 16]])
  })
})

describe("una tabla que se repite", () => {
  it("se llena cuantas veces haga falta", () => {
    expect(tableCopies(weeks, {}).map(({ answers, lines }) => [answers, lines.length])).toEqual([[{}, 4]])
    expect(tableCopies(weeks, twoUnits).map(({ index, lines }) => [index, lines.map(({ number }) => number)])).toEqual([[0, [null, null, 1, 2, 3, null]], [1, [null, null, 4, null]]])
  })

  it("imprime solo las tablas escritas, separadas, o una en blanco si no hay ninguna", () => {
    const printed = filledTables(weeks, { tabla_unidades: [{ nombre: "Uno" }, {}, { fila_semanas: [{}] }, { nombre: "Cuatro" }] })
    expect(printed.map(({ type }) => type)).toEqual(["table", "paragraph", "table"])
    expect(printed.some((node) => node.attrs?.repeat)).toBe(false)
    expect(filledTables(weeks, {}).map(({ type }) => type)).toEqual(["table"])
  })

  it("pide lo obligatorio de la primera tabla y de las que tengan algo escrito", () => {
    const missing = (value: unknown) => pendingCells(asUnits(value)).map((cell) => cell.id)
    expect(missing({})).toEqual(["nombre", "acd"])
    expect(missing({ tabla_unidades: [{ nombre: "Uno", fila_semanas: [{ acd: 1 }] }, {}, { fila_semanas: [{ ape: 2 }] }] })).toEqual(["nombre", "acd"])
  })

  it("mientras se llena también pide lo de las tablas agregadas en blanco", () => {
    const missing = (value: unknown) => pendingCells(asUnits(value), true).map((cell) => cell.id)
    expect(missing({ tabla_unidades: [{ nombre: "Uno", fila_semanas: [{ acd: 1 }] }, {}] })).toEqual(["nombre", "acd"])
    expect(missing({ tabla_unidades: [{ nombre: "Uno", fila_semanas: [{ acd: 1 }, {}] }] })).toEqual([])
  })

  it("tablas en blanco no cuentan como contestada", () => {
    expect(responseAnswered(asUnits({ tabla_unidades: [{}, { fila_semanas: [{}, {}] }] }))).toBe(false)
    expect(responseAnswered(asUnits({ tabla_unidades: [{}, { fila_semanas: [{}, { acd: 0 }] }] }))).toBe(true)
  })
})
