// @vitest-environment node
import { describe, expect, it } from "vitest"
import { defineBlock } from "./blockDefinition"
import { officialDefinition } from "./officialTemplate"
import { list, phpIdentical, record, type PhpRecord } from "./phpValues"
import { blockDesigns, buildTable, designWithKeys, guardTable, lockedTable, readTable } from "./repeatableTable"
import { goldenTemplate } from "./testing"

const definition = officialDefinition()
const variables = Object.keys(definition.variables)
const stored = (kind: string): PhpRecord => record(definition.blocks[kind])
const rebuilt = (design: PhpRecord): PhpRecord => defineBlock(String(design.kind), buildTable(designWithKeys(structuredClone(design))), variables)
const without = (item: PhpRecord, name: string): PhpRecord => Object.fromEntries(Object.entries(item).filter(([key]) => key !== name))
const comparable = (block: PhpRecord): PhpRecord => ({ label: block.label, props: block.props, value: block.value, rules: block.rules, layout: block.layout })

describe("lists the teacher fills with entries", () => {
  it("reads the official objectives and results as lists of entries", () => {
    const objectives = readTable("objetivos_especificos", stored("objetivos_especificos"), variables)
    const results = readTable("resultados_aprendizaje", stored("resultados_aprendizaje"), variables)

    expect(objectives.reason).toBeNull()
    expect(objectives.design).toMatchObject({
      kind: "objetivos_especificos",
      label: "Objetivos específicos",
      list: "objetivos",
      item: "objetivo",
      min: 1,
      max: 8,
      initial: 1,
      shape: "entries",
      entry: { max_length: 1000, multiline: true, help: "Escribe un objetivo específico." },
      same_count_as: null,
      columns: [],
    })
    expect(results.design).toMatchObject({ shape: "entries", list: "resultados", item: "resultado", same_count_as: "objetivos_especificos/objetivos" })
    expect(lockedTable("objetivos_especificos", stored("objetivos_especificos"), variables)).toBeNull()
    expect(lockedTable("resultados_aprendizaje", stored("resultados_aprendizaje"), variables)).toBeNull()
  })

  it("rebuilds both official lists byte for byte", () => {
    for (const kind of ["objetivos_especificos", "resultados_aprendizaje"]) {
      const design = readTable(kind, stored(kind), variables).design!
      const block = rebuilt(design)
      expect(phpIdentical(comparable(block), comparable(stored(kind)))).toBe(true)
      expect(JSON.stringify(block)).toBe(JSON.stringify(stored(kind)))
      expect(() => guardTable(kind, stored(kind), block, variables)).not.toThrow()
    }
  })

  it("builds the official objectives from scratch", () => {
    const design = {
      kind: "objetivos_especificos",
      label: "Objetivos específicos",
      item: "objetivo",
      min: 1,
      max: 8,
      initial: 1,
      band: null,
      shape: "entries",
      entry: { max_length: 1000, multiline: true, help: "Escribe un objetivo específico." },
      same_count_as: null,
      columns: [],
      extras: { rules: [] },
    }
    const block = rebuilt({ ...design, list: "objetivos" })
    const { errorMessage: _message, ...items } = record(record(record(stored("objetivos_especificos").value).objetivos).items)
    void _message
    expect(block.layout).toEqual(stored("objetivos_especificos").layout)
    expect(record(record(block.value).objetivos).items).toEqual(items)
    expect(rebuilt({ ...design, list: "resultados", item: "resultado", same_count_as: "objetivos_especificos/objetivos" }).value).toMatchObject({ resultados: { sameCountAs: "objetivos_especificos/objetivos" } })
  })

  it("keeps the entry error message only while the limit does not change", () => {
    const design = readTable("objetivos_especificos", stored("objetivos_especificos"), variables).design!
    const longer = rebuilt({ ...design, entry: { ...record(design.entry), max_length: 2000 } })
    expect(record(record(record(longer.value).objetivos).items).errorMessage ?? null).toBeNull()
    expect(record(record(record(rebuilt({ ...design, entry: { ...record(design.entry), help: "Otra ayuda" } }).value).objetivos).items).errorMessage).toBe("Un objetivo específico supera los 1000 caracteres.")
  })

  it("leaves the tables with rows exactly as before", () => {
    const golden = goldenTemplate().definition!
    const names = Object.keys(golden.variables)
    const original = record(golden.blocks.bibliografia)
    const books = readTable("bibliografia", original, names).design!
    const build = (design: PhpRecord): PhpRecord => defineBlock("bibliografia", buildTable(designWithKeys(structuredClone(design)), true), names)
    expect(Object.keys(books)).toEqual(["kind", "label", "list", "item", "min", "max", "initial", "band", "columns", "extras"])
    expect(phpIdentical(comparable(build(books)), comparable(original))).toBe(true)
    expect(JSON.stringify(build({ ...books, shape: "rows" }))).toBe(JSON.stringify(build(books)))
    expect(blockDesigns(definition).unidades.design).toBeNull()
  })
})

describe("tables with a styled header and the library catalog", () => {
  const books = (): PhpRecord => readTable("bibliografia", stored("bibliografia"), variables).design!
  const scratch = {
    kind: "bibliografia",
    label: "Bibliografía",
    list: "libros",
    item: "libro",
    min: 1,
    max: 40,
    initial: 1,
    band: "#E1E9F4",
    header: { background: "#4F81BD", color: "#FFFFFF", size: 9, bold: false },
    columns: [
      { title: "Autor", type: "text", max_length: 1000, multiline: false, width: null, required: false, catalog: "author" },
      { title: "Título", type: "text", max_length: 1000, multiline: false, width: null, required: true, catalog: "title" },
      { key: "anio", title: "Año", type: "text", max_length: 1000, multiline: false, width: null, required: false, catalog: "year" },
      { title: "Ciudad", type: "text", max_length: 1000, multiline: false, width: null, required: false, catalog: "place" },
      { title: "Editorial", type: "text", max_length: 1000, multiline: false, width: null, required: false, catalog: "publisher" },
      { title: "ISBN", type: "text", max_length: 1000, multiline: false, width: null, required: false, catalog: "isbn" },
      { key: "codigo", title: "Código", type: "text", max_length: 1000, multiline: false, width: null, required: false, catalog: "format" },
    ],
  }

  it("reads the official bibliography with its header style and keeps it unlocked", () => {
    const read = readTable("bibliografia", stored("bibliografia"), variables)
    expect(read.reason).toBeNull()
    expect(read.design).toMatchObject({ kind: "bibliografia", list: "libros", item: "libro", band: "#E1E9F4", header: { background: "#4F81BD", color: "#FFFFFF", size: 9, bold: false } })
    expect(record(read.design!.extras).catalog).toEqual(stored("bibliografia").catalog)
    expect(lockedTable("bibliografia", stored("bibliografia"), variables)).toBeNull()
    expect(blockDesigns(definition).bibliografia.design).not.toBeNull()
  })

  it("rebuilds the official bibliography byte for byte", () => {
    const block = rebuilt(books())
    expect(phpIdentical(block, stored("bibliografia"))).toBe(true)
    expect(JSON.stringify(block)).toBe(JSON.stringify(stored("bibliografia")))
    expect(() => guardTable("bibliografia", stored("bibliografia"), block, variables)).not.toThrow()
  })

  it("builds the official bibliography from scratch, apart from the saved messages", () => {
    const block = rebuilt(scratch)
    const official = stored("bibliografia")
    expect(block.layout).toEqual(official.layout)
    expect(block.catalog).toEqual(official.catalog)
    expect(JSON.stringify(block.catalog)).toBe(JSON.stringify(official.catalog))
    expect((block.rules as unknown[])[0]).toMatchObject({ on: "submit", checks: [{ filled: "libros.*.titulo", equals: { count: "libros" } }] })
    const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (key, item) => (key === "errorMessage" ? undefined : item)))
    expect(strip(block.value)).toEqual(strip(official.value))
    const withRules = rebuilt({ ...scratch, extras: { rules: official.rules, column_errors: record(books().extras).column_errors, list_error: record(books().extras).list_error } })
    expect(JSON.stringify(withRules)).toBe(JSON.stringify(official))
    const named = rebuilt({ ...scratch, columns: scratch.columns.map((column) => without(column, "key")) })
    expect(Object.keys(record(record(record(record(named.value).libros).items).properties))).toEqual(["autor", "titulo", "ano", "ciudad", "editorial", "isbn", "codigo"])
    expect(record(named.catalog).map).toEqual({ author: "autor", title: "titulo", year: "ano", place: "ciudad", publisher: "editorial", isbn: "isbn", format: "codigo" })
  })

  it("maps the catalog only from text columns and keeps the old catalog when no column has one", () => {
    const design = books()
    expect(rebuilt(design).catalog).toEqual(stored("bibliografia").catalog)
    const mapped = rebuilt({ ...scratch, columns: scratch.columns.map((column, index) => (index < 2 ? column : { ...column, catalog: undefined })) })
    expect(mapped.catalog).toEqual({ list: "libros", map: { author: "autor", title: "titulo" } })
    const none = rebuilt({ ...scratch, columns: scratch.columns.map((column) => ({ ...column, catalog: undefined })) })
    expect(none).not.toHaveProperty("catalog")
  })

  it("leaves designs without a header style or catalog exactly as before", () => {
    const plain = { ...scratch, band: null, header: undefined, columns: scratch.columns.map((column) => without(column, "catalog")) }
    const withNulls = { ...plain, header: null, columns: plain.columns.map((column) => ({ ...column, catalog: null })) }
    expect(JSON.stringify(rebuilt(withNulls))).toBe(JSON.stringify(rebuilt(plain)))
    expect(JSON.stringify(buildTable(designWithKeys(structuredClone(plain))).layout)).toBe(JSON.stringify(buildTable(designWithKeys(structuredClone({ ...plain, header: { background: null, color: null, size: null, bold: null } }))).layout))
  })
})

describe("tables with grouped headers and options shown as columns", () => {
  const contribution = (): PhpRecord => readTable("contribucion_perfil", stored("contribucion_perfil"), variables).design!
  const heading = "Nivel de contribución (resultados de aprendizaje del perfil de egreso de la carrera)"
  const scratch = {
    kind: "contribucion_perfil",
    label: "Relación con el perfil de egreso",
    item: "resultado",
    min: 4,
    max: 100,
    initial: 4,
    band: null,
    header: { background: null, color: null, size: 9, bold: null, sub_size: 7 },
    columns: [
      { key: "resultado", title: "Resultados de aprendizaje de la asignatura", type: "text", max_length: 1000, multiline: true, width: null, required: false },
      { key: "nivel", title: "Nivel de contribución", type: "choice", options: [{ value: "alta", label: "ALTA (A)" }, { value: "media", label: "MEDIA (M)" }, { value: "baja", label: "BAJA (B)" }], display: "círculo", option_columns: true, heading, width: null, required: false },
      { key: "perfil", title: "Resultados de aprendizaje que aportan al perfil de egreso de la carrera", type: "text", max_length: 1000, multiline: true, width: null, required: false },
    ],
  }

  it("reads the official contribution to the graduate profile and keeps it unlocked", () => {
    const read = readTable("contribucion_perfil", stored("contribucion_perfil"), variables)
    expect(read.reason).toBeNull()
    expect(read.design).toMatchObject({ kind: "contribucion_perfil", list: "filas", item: "resultado", min: 4, max: 100, initial: 4, header: { background: null, color: null, size: 9, bold: null, sub_size: 7 } })
    expect(read.design!.columns).toEqual([
      { key: "resultado", title: "Resultados de aprendizaje de la asignatura", type: "text", max_length: 1000, multiline: true, width: null, required: false },
      { key: "nivel", title: "Nivel de contribución", type: "choice", options: [{ value: "alta", label: "ALTA (A)" }, { value: "media", label: "MEDIA (M)" }, { value: "baja", label: "BAJA (B)" }], display: "círculo", option_columns: true, heading, width: null, required: false },
      { key: "perfil", title: "Resultados de aprendizaje que aportan al perfil de egreso de la carrera", type: "text", max_length: 1000, multiline: true, width: null, required: false },
    ])
    expect(lockedTable("contribucion_perfil", stored("contribucion_perfil"), variables)).toBeNull()
    expect(blockDesigns(definition).contribucion_perfil.design).not.toBeNull()
  })

  it("rebuilds the official contribution byte for byte", () => {
    const block = rebuilt(contribution())
    expect(JSON.stringify(block)).toBe(JSON.stringify(stored("contribucion_perfil")))
    expect(() => guardTable("contribucion_perfil", stored("contribucion_perfil"), block, variables)).not.toThrow()
  })

  it("builds the official contribution from scratch", () => {
    expect(JSON.stringify(rebuilt({ ...scratch, list: "filas" }))).toBe(JSON.stringify(stored("contribucion_perfil")))
    expect(JSON.stringify(rebuilt(scratch))).toBe(JSON.stringify(stored("contribucion_perfil")))
    const named = rebuilt({ ...scratch, columns: scratch.columns.map((column) => ({ ...without(column, "key"), ...(column.options ? { options: column.options.map((option) => without(option, "value")) } : {}) })) })
    expect(Object.keys(record(record(record(record(named.value).filas).items).properties))).toEqual(["resultados_de_aprendizaje_de_la_asig", "nivel_de_contribucion", "resultados_de_aprendizaje_que_aporta"])
    expect(JSON.stringify(record(record(record(record(record(named.value).filas).items).properties).nivel_de_contribucion).oneOf)).toBe(JSON.stringify([{ const: "alta_a", title: "ALTA (A)" }, { const: "media_m", title: "MEDIA (M)" }, { const: "baja_b", title: "BAJA (B)" }]))
  })

  it("prints the grouped header over the options and one cell per option", () => {
    const layout = JSON.stringify(rebuilt({ ...scratch, header: null, columns: scratch.columns.map((column) => ({ ...column, heading: undefined, display: undefined, width: 80 })) }).layout)
    expect(layout).toContain('"colspan":3,"rowspan":1,"colwidth":null')
    expect(layout).toContain('"text":"Nivel de contribución"')
    expect(layout).toContain('"colspan":1,"rowspan":2,"colwidth":[80]')
    expect(layout).toContain('{"type":"slot","attrs":{"value":"nivel","option":"baja"}}')
    const read = readTable("contribucion_perfil", defineBlock("contribucion_perfil", buildTable(designWithKeys(structuredClone({ ...scratch, columns: scratch.columns.map((column) => ({ ...column, width: 80 })) }))), variables), variables)
    expect(read.design).not.toBeNull()
    expect(record(list(read.design!.columns)[1])).toMatchObject({ option_columns: true, width: 80 })
  })

  it("leaves designs without grouped headers exactly as before", () => {
    const plain = { ...scratch, header: { background: null, color: null, size: 9, bold: null }, columns: scratch.columns.map((column) => without(without(without(column, "option_columns"), "heading"), "display")) }
    const off = { ...plain, header: { ...plain.header, sub_size: null }, columns: plain.columns.map((column) => ({ ...column, option_columns: false, heading: null })) }
    expect(JSON.stringify(rebuilt(off))).toBe(JSON.stringify(rebuilt(plain)))
    expect(JSON.stringify(rebuilt(plain))).not.toContain('"rowspan":2')
  })
})

describe("fixed tables the admin writes", () => {
  const evaluation = (): PhpRecord => readTable("evaluacion", stored("evaluacion"), variables).design!
  const blue = { background: "#4F81BD", color: "#FFFFFF", bold: true }
  const light = { background: "#E1E9F4" }
  const headings = ["INDICADORES", "PRIMER PARCIAL (PUNTOS)", "PONDERACIÓN", "SEGUNDO PARCIAL (PUNTOS)", "PONDERACIÓN"]
  const widths = [200, 140, 160, 140, 160]
  const body = (texts: string[], look: PhpRecord) => ({ cells: texts.map((text, index) => ({ text, ...look, ...(index > 0 ? { align: "center" } : {}) })) })
  const scratchTable = (zero: boolean, rows: string[][]) => ({
    when: { variable: "horas_practicas", zero },
    rows: [
      { cells: headings.map((text, index) => ({ text, header: true, width: [widths[index]], ...blue, align: "center", size: 9 })) },
      ...rows.map((texts, index) => body(texts, index % 2 === 0 ? light : {})),
      body(["TOTAL", "10 PUNTOS", "5 PUNTOS", "10 PUNTOS", "5 PUNTOS"], blue),
    ],
  })
  const scratch = {
    kind: "evaluacion",
    label: "Indicadores de evaluación por parcial",
    shape: "fixed",
    tables: [
      scratchTable(false, [
        ["Aprendizaje en contacto con el docente", "2.5 PUNTOS", "1.25", "2.5 PUNTOS", "1.25"],
        ["Aprendizaje práctico-experimental", "2.0 PUNTOS", "1.0", "2.0 PUNTOS", "1.0"],
        ["Aprendizaje autónomo", "2.0 PUNTOS", "1.0", "2.0 PUNTOS", "1.0"],
        ["Evaluación parcial de los aprendizajes", "3.5 PUNTOS", "1.75", "3.5 PUNTOS", "1.75"],
      ]),
      scratchTable(true, [
        ["Aprendizaje en contacto con el docente", "3.5 PUNTOS", "1.75", "3.5 PUNTOS", "1.75"],
        ["Aprendizaje autónomo", "3.0 PUNTOS", "1.5", "3.0 PUNTOS", "1.5"],
        ["Evaluación parcial de los aprendizajes", "3.5 PUNTOS", "1.75", "3.5 PUNTOS", "1.75"],
      ]),
    ],
  }

  it("reads the official evaluation as two fixed tables under opposite conditions and keeps it unlocked", () => {
    const read = readTable("evaluacion", stored("evaluacion"), variables)
    expect(read.reason).toBeNull()
    expect(read.design).toMatchObject({ kind: "evaluacion", label: "Indicadores de evaluación por parcial", shape: "fixed", columns: [] })
    const tables = list(read.design!.tables).map(record)
    expect(tables.map((table) => table.when)).toEqual([{ variable: "horas_practicas", zero: false }, { variable: "horas_practicas", zero: true }])
    expect(list(record(list(tables[0].rows)[0]).cells)[0]).toEqual({ text: "INDICADORES", header: true, width: [200], background: "#4F81BD", color: "#FFFFFF", align: "center", bold: true, size: 9 })
    expect(list(record(list(tables[0].rows)[2]).cells)[1]).toEqual({ text: "2.0 PUNTOS", align: "center" })
    expect(lockedTable("evaluacion", stored("evaluacion"), variables)).toBeNull()
    expect(blockDesigns(definition).evaluacion.design).not.toBeNull()
  })

  it("rebuilds the official evaluation byte for byte", () => {
    const block = rebuilt(evaluation())
    expect(JSON.stringify(comparable(block))).toBe(JSON.stringify(comparable(stored("evaluacion"))))
    expect(phpIdentical(block, stored("evaluacion"))).toBe(true)
    expect(() => guardTable("evaluacion", stored("evaluacion"), block, variables)).not.toThrow()
  })

  it("builds the official evaluation from scratch", () => {
    expect(phpIdentical(rebuilt(scratch), stored("evaluacion"))).toBe(true)
    expect(JSON.stringify(rebuilt(scratch).layout)).toBe(JSON.stringify(stored("evaluacion").layout))
  })

  it("reads and rebuilds a fixed table with merged headers", () => {
    const golden = record(goldenTemplate().definition!.blocks.evaluacion)
    const read = readTable("evaluacion", golden, variables)
    expect(read.reason).toBeNull()
    expect(list(record(list(record(list(read.design!.tables)[0]).rows)[0]).cells)).toEqual([
      { text: "INDICADORES", header: true, rowspan: 2, background: "#C3D4EA", bold: true },
      { text: "PRIMER PARCIAL", header: true, colspan: 2, background: "#C3D4EA", bold: true },
      { text: "SEGUNDO PARCIAL", header: true, colspan: 2, background: "#C3D4EA", bold: true },
    ])
    expect(phpIdentical(rebuilt(read.design!), golden)).toBe(true)
  })

  it("prints a system data cell and shows the table only under its condition", () => {
    const design = {
      kind: "horas",
      label: "Horas",
      shape: "fixed",
      tables: [{ when: { variable: "horas_practicas", zero: false }, rows: [{ cells: [{ text: "Horas prácticas", header: true, colspan: 2, width: [100, 80] }] }, { cells: [{ text: "Total" }, { variable: "horas_practicas" }] }] }],
    }
    const block = rebuilt(design)
    const table = list(block.layout)[0] as PhpRecord
    expect(table.attrs).toEqual({ when: { variable: "horas_practicas", zero: false } })
    expect(JSON.stringify(table)).toContain('{"type":"variable","attrs":{"id":"horas_practicas","label":"horas_practicas"}}')
    expect(JSON.stringify(table)).toContain('"colspan":2,"rowspan":1,"colwidth":[100,80]')
    expect(block.value).toEqual({})
    const read = readTable("horas", block, variables)
    expect(read.design).toMatchObject({ shape: "fixed", tables: [{ when: { variable: "horas_practicas", zero: false } }] })
    expect(list(record(list(record(list(read.design!.tables)[0]).rows)[1]).cells)[1]).toEqual({ variable: "horas_practicas" })
    expect(JSON.stringify(rebuilt(read.design!))).toBe(JSON.stringify(block))
  })

  it("builds a table without condition when the admin does not choose one", () => {
    const block = rebuilt({ kind: "nota", label: "Nota", shape: "fixed", tables: [{ when: null, rows: [{ cells: [{ text: "Fijo" }] }] }] })
    expect((list(block.layout)[0] as PhpRecord).attrs).toBeUndefined()
    expect(readTable("nota", block, variables).design).toMatchObject({ tables: [{ when: null }] })
  })
})

describe("fixed tables with questions the teacher answers", () => {
  const identification = (): PhpRecord => readTable("identificacion", stored("identificacion"), variables).design!
  const rows = (design: PhpRecord): PhpRecord[] => list(record(list(design.tables)[0]).rows).map(record)
  const cells = (design: PhpRecord, row: number): unknown[] => list(rows(design)[row]!.cells)
  const renamed = (block: PhpRecord): string =>
    JSON.stringify(block)
      .replaceAll('"disability', '"preguntas')
      .replaceAll("preguntas.answer", "preguntas.pregunta_1")
      .replaceAll("preguntas.type", "preguntas.pregunta_2")
      .replaceAll("preguntas.description", "preguntas.pregunta_3")
  const official = (): PhpRecord => {
    const block = structuredClone(stored("identificacion"))
    const properties = record(record(record(block.value).disability).properties)
    for (const schema of Object.values(properties)) delete record(schema).errorMessage
    const value = { preguntas: { type: "object", properties: { pregunta_1: properties.answer, pregunta_2: { ...record(properties.type), keep_if: { value: "pregunta_1", equals: "si" } }, pregunta_3: { ...record(properties.description), keep_if: { value: "pregunta_1", equals: "si" } } } } }
    return { ...block, value, layout: JSON.parse(renamed(record({ layout: block.layout }))).layout }
  }

  it("reads the official identification as a fixed table with its disability questions and keeps it unlocked", () => {
    const read = readTable("identificacion", stored("identificacion"), variables)
    expect(read.reason).toBeNull()
    expect(read.design).toMatchObject({ kind: "identificacion", label: "Identificación institucional", shape: "fixed", group: "disability", columns: [] })
    expect(read.design!.questions).toEqual([
      { key: "answer", title: "Estudiantes con discapacidad", type: "choice", options: [{ value: "si", label: "Sí" }, { value: "no", label: "No" }] },
      { key: "type", title: "Tipo de discapacidad", type: "text", max_length: 500, multiline: false, show_if: { question: "answer", equals: "si" } },
      { key: "description", title: "Breve descripción", type: "text", max_length: 500, multiline: true, show_if: { question: "answer", equals: "si" } },
    ])
    expect(record(record(read.design!.extras).question_errors).answer).toMatchObject({ message: "La respuesta sobre estudiantes con discapacidad no es válida." })
    expect(cells(read.design!, 0)[0]).toEqual({ parts: [{ text: "FACULTAD: " }, { variable: "nombre_facultad" }], header: true, colspan: 9, width: [144, 66, 38, 28, 50, 25, 109, 84, 81], background: "#4F81BD", color: "#FFFFFF", bold: true })
    expect(cells(read.design!, 9).slice(1)).toEqual([{ text: "Sí", rowspan: 2 }, { question: "answer", option: "si", rowspan: 2 }, { parts: [{ text: "Tipo de discapacidad: " }, { question: "type" }], colspan: 5 }])
    expect(cells(read.design!, 11)).toEqual([{ text: "No" }, { question: "answer", option: "no" }, { text: "", colspan: 5 }])
    expect(lockedTable("identificacion", stored("identificacion"), variables)).toBeNull()
    expect(blockDesigns(definition).identificacion.design).not.toBeNull()
  })

  it("rebuilds the official identification byte for byte", () => {
    const block = rebuilt(identification())
    expect(JSON.stringify(comparable(block))).toBe(JSON.stringify(comparable(stored("identificacion"))))
    expect(phpIdentical(block, stored("identificacion"))).toBe(true)
    expect(() => guardTable("identificacion", stored("identificacion"), block, variables)).not.toThrow()
  })

  it("reads and rebuilds the identification of the golden template", () => {
    const golden = record(goldenTemplate().definition!.blocks.identificacion)
    const read = readTable("identificacion", golden, variables)
    expect(read.reason).toBeNull()
    expect(phpIdentical(rebuilt(read.design!), golden)).toBe(true)
  })

  it("builds the official identification from scratch, apart from the internal names and the saved messages", () => {
    const design = structuredClone(identification())
    delete design.group
    delete design.extras
    design.questions = [
      { key: "pregunta_1", title: "Estudiantes con discapacidad", type: "choice", options: [{ label: "Sí" }, { label: "No" }] },
      { key: "pregunta_2", title: "Tipo de discapacidad", type: "text", max_length: 500, multiline: false, show_if: { question: "pregunta_1", equals: "si" } },
      { key: "pregunta_3", title: "Breve descripción", type: "text", max_length: 500, multiline: true, show_if: { question: "pregunta_1", equals: "si" } },
    ]
    design.tables = JSON.parse(JSON.stringify(design.tables).replaceAll('"question":"answer"', '"question":"pregunta_1"').replaceAll('"question":"type"', '"question":"pregunta_2"').replaceAll('"question":"description"', '"question":"pregunta_3"'))
    const block = rebuilt(design)
    expect(renamed(block.layout as PhpRecord)).toBe(renamed(stored("identificacion").layout as PhpRecord))
    expect(JSON.stringify(block.value)).toBe(JSON.stringify(official().value))
    expect(phpIdentical(block, defineBlock("identificacion", official(), variables))).toBe(true)
  })

  it("keeps a question message only while the question does not change", () => {
    const design = structuredClone(identification())
    const changed = { ...design, questions: list(design.questions).map((question, index) => (index === 0 ? { ...record(question), title: "Otra pregunta" } : question)) }
    const answer = record(record(record(rebuilt(changed).value).disability).properties).answer
    expect(record(answer).errorMessage).toBeUndefined()
    expect(record(record(record(record(rebuilt(design).value).disability).properties).type).errorMessage).toBe("El texto sobre discapacidad admite hasta 500 caracteres.")
  })

  it("names the group and the questions when the admin leaves them out", () => {
    const block = rebuilt({
      kind: "apoyos",
      label: "Apoyos",
      shape: "fixed",
      questions: [{ title: "¿Necesita apoyo?", type: "choice", options: [{ label: "Sí" }, { label: "No" }] }],
      tables: [{ when: null, rows: [{ cells: [{ text: "Apoyo" }, { parts: [{ text: "Marque: " }, { variable: "nombre_docente" }] }] }] }],
    })
    expect(block.value).toEqual({ preguntas: { type: "object", properties: { necesita_apoyo: { type: "string", title: "¿Necesita apoyo?", oneOf: [{ const: "si", title: "Sí" }, { const: "no", title: "No" }] } } } })
    expect(JSON.stringify(block.layout)).toContain('"content":[{"type":"text","text":"Marque: "},{"type":"variable","attrs":{"id":"nombre_docente","label":"nombre_docente"}}]')
  })
})
