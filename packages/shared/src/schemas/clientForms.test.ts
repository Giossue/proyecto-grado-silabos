import { describe, expect, it } from "vitest"
import { schemaErrors } from "./issues"
import { NEW_PARALLELS_INCOMPLETE, newParallelsSchema, supportDocumentFormSchema } from "./academic"
import { signingFormSchema } from "./signature"
import { CONDITION_OPTIONS_REQUIRED, RESPONSE_OPTIONS_REQUIRED, conditionChoiceSchema, responseToolSchema, tableDesignSchema, tableDesignerSchema } from "./template"

const UUID = "01a1c5ba-2222-7000-8000-999999999999"

describe("client form schemas", () => {
  it("ask for the signature file and its password", async () => {
    expect(await schemaErrors(signingFormSchema, { certificate: null, password: "" })).toEqual({
      certificate: ["Elija su archivo .p12 o .pfx"],
      password: ["Escriba la clave de su firma"],
    })
    expect(await schemaErrors(signingFormSchema, { certificate: new File(["x"], "firma.p12"), password: "clave" })).toEqual({})
  })

  it("ask for the support document file and a trimmed name of up to 180 characters", async () => {
    expect(await schemaErrors(supportDocumentFormSchema, { file: null, title: "   " })).toEqual({
      file: ["Elija el archivo."],
      title: ["Escriba el nombre del documento."],
    })
    expect(await schemaErrors(supportDocumentFormSchema, { file: new File(["x"], "guia.pdf"), title: "a".repeat(181) })).toEqual({ title: ["El nombre no puede pasar de 180 caracteres."] })
  })

  it("require the shift and the teacher of new parallels", async () => {
    expect(Object.keys(await schemaErrors(newParallelsSchema(), { shift: "", user_id: "" })).sort()).toEqual(["shift", "user_id"])
    expect(await schemaErrors(newParallelsSchema(), { shift: "matutina", user_id: UUID })).toEqual({})
    expect(NEW_PARALLELS_INCOMPLETE).toBe("Elija la jornada y el docente de los nuevos paralelos")
  })

  it("need at least one option once a condition source is chosen", async () => {
    expect(await schemaErrors(conditionChoiceSchema, { source: "", options: [] })).toEqual({})
    expect(await schemaErrors(conditionChoiceSchema, { source: "campo", options: [] })).toEqual({ options: [CONDITION_OPTIONS_REQUIRED] })
    expect(await schemaErrors(conditionChoiceSchema, { source: "campo", options: ["a"] })).toEqual({})
  })
})

describe("response tool schema", () => {
  const values = { kind: "texto", options: [], required: true, help: "", minChoices: "", maxChoices: "", display: "lista", condition: { source: "", options: [] } }
  const two = [{ const: "o1", title: "Aula" }, { const: "o2", title: "Campo" }]

  it("checks how many choices to pick against the options", async () => {
    const free = responseToolSchema({ fixed: false, conditional: false, current: null })
    expect(await schemaErrors(free, values)).toEqual({})
    expect(await schemaErrors(free, { ...values, kind: "varias", minChoices: "1" })).toEqual({ settings: ["Escriba las opciones antes de fijar cuántas elegir."] })
    expect(await schemaErrors(free, { ...values, kind: "varias", options: two, minChoices: "3" })).toEqual({ settings: ["Cuántas elegir va de 1 a 2, el número de opciones."] })
    expect(await schemaErrors(free, { ...values, kind: "varias", options: two, minChoices: "2", maxChoices: "1" })).toEqual({ settings: ["El mínimo para elegir no puede superar el máximo."] })
    expect(await schemaErrors(free, { ...values, kind: "varias", options: two, minChoices: "1", maxChoices: "2" })).toEqual({})
  })

  it("asks for options and keeps the fixed choice counts when Administración fixed the response", async () => {
    const fixed = responseToolSchema({ fixed: true, conditional: false, current: { minChoices: 3 } })
    expect(Object.keys(await schemaErrors(fixed, { ...values, kind: "varias" }))).toEqual(["options", "settings"])
    expect(await schemaErrors(fixed, { ...values, kind: "varias", options: two })).toEqual({ settings: ["Esta respuesta pide elegir al menos 3: deje al menos 3 opciones."] })
    const capped = responseToolSchema({ fixed: true, conditional: false, current: { maxChoices: 1 } })
    expect(await schemaErrors(capped, { ...values, kind: "una", options: [] })).toEqual({ options: [RESPONSE_OPTIONS_REQUIRED], settings: ["Esta respuesta permite elegir hasta 1: deje al menos 1 opción."] })
  })

  it("asks for an option of «Mostrar solo si» only when the condition is shown", async () => {
    const condition = { source: "campo:0", options: [] }
    expect(await schemaErrors(responseToolSchema({ fixed: false, conditional: true, current: null }), { ...values, condition })).toEqual({ condition: ["Elija al menos una opción para «Mostrar solo si»"] })
    expect(await schemaErrors(responseToolSchema({ fixed: false, conditional: false, current: null }), { ...values, condition })).toEqual({})
  })

  it("turns the written settings into numbers", () => {
    const parsed = responseToolSchema({ fixed: false, conditional: false, current: null }).parse({ ...values, kind: "varias", options: two, help: "Ayuda", minChoices: " 1 ", maxChoices: "" })
    expect(parsed.settings).toEqual({ required: true, help: "Ayuda", minChoices: 1, maxChoices: undefined, display: "lista" })
  })
})

describe("table designer schema", () => {
  const draft = {
    kind: "libros", label: "  Libros ", list: "filas", item: " libro ", min: "1", max: " 20 ", initial: "x", band: null, extras: { rules: [] },
    columns: [
      { key: "autor", title: " Autor ", type: "text", max_length: "200", multiline: true, maximum: "999.99", decimals: "2", width: "", required: true, options: [] },
      { title: "Horas", type: "number", max_length: "1000", multiline: false, maximum: "12,5", decimals: "1", width: "90", required: false, options: [] },
      { title: "Lugar", type: "choice", max_length: "1000", multiline: false, maximum: "999.99", decimals: "2", width: "abc", required: false, options: [{ value: "o1", label: "Aula" }, { label: "Campo" }] },
    ],
  }

  it("converts the draft into the design the server validates with tableDesignSchema", async () => {
    const design = tableDesignerSchema.parse(draft)
    expect(design).toEqual({
      kind: "libros", label: "Libros", list: "filas", item: "libro", min: 1, max: 20, initial: "x", band: null, extras: { rules: [] },
      columns: [
        { key: "autor", title: "Autor", type: "text", width: null, required: true, max_length: 200, multiline: true },
        { title: "Horas", type: "number", width: 90, required: false, maximum: 12.5, decimals: 1 },
        { title: "Lugar", type: "choice", width: "abc", required: false, options: [{ value: "o1", label: "Aula" }, { label: "Campo" }] },
      ],
    })
    expect(await schemaErrors(tableDesignSchema(design), design)).toEqual({ initial: ["El campo filas al empezar debe ser un número entero.", "«Al empezar» debe estar entre el mínimo y el máximo."], "columns.2.width": ["El campo ancho debe ser un número entero.", "El campo ancho debe ser al menos 20."] })
  })

  it("leaves out the extras the design does not have", () => {
    expect(tableDesignerSchema.parse({ ...draft, extras: undefined })).not.toHaveProperty("extras")
  })

  it("turns a list draft into entries without columns", async () => {
    const list = { kind: "metas", label: " Metas ", list: "metas", item: " meta ", min: "1", max: "6", initial: "1", band: null, columns: [], shape: "entries" as const, entry: { max_length: " 500 ", multiline: true, help: "  " }, same_count_as: "objetivos_especificos/objetivos" }
    const design = tableDesignerSchema.parse(list)
    expect(design).toEqual({
      kind: "metas", label: "Metas", list: "metas", item: "meta", min: 1, max: 6, initial: 1, band: null,
      shape: "entries", entry: { max_length: 500, multiline: true, help: null }, same_count_as: "objetivos_especificos/objetivos", columns: [],
    })
    expect(await schemaErrors(tableDesignSchema(design), design)).toEqual({})
    const { columns: _columns, ...withoutColumns } = design
    void _columns
    expect(await schemaErrors(tableDesignSchema(withoutColumns), withoutColumns)).toEqual({})
    expect(tableDesignerSchema.safeParse({ ...list, same_count_as: "" }).error?.issues.map((issue) => [issue.path.join("."), issue.message])).toEqual([["same_count_as", "Elija una lista anterior para «Misma cantidad que otra lista»."]])
  })

  it("explains in Spanish what is wrong with a list", async () => {
    const list = { kind: "metas", label: "Metas", list: "metas", item: "meta", min: 1, max: 6, initial: 1, band: null, shape: "entries", entry: { max_length: 30000, multiline: "si", help: "x".repeat(201) }, same_count_as: "otra lista" }
    expect(await schemaErrors(tableDesignSchema(list), list)).toEqual({
      "entry.max_length": ["El campo máximo de caracteres no debe ser mayor que 20000."],
      "entry.multiline": ["El campo varias líneas debe ser verdadero o falso."],
      "entry.help": ["El campo ayuda de ejemplo no debe tener más de 200 caracteres."],
      same_count_as: ["Elija una lista anterior para «Misma cantidad que otra lista»."],
    })
    const words = { ...list, item: "", min: 5, max: 2, entry: { max_length: 10 }, same_count_as: null }
    expect(await schemaErrors(tableDesignSchema(words), words)).toEqual({
      item: ["El campo nombre de cada entrada es obligatorio."],
      max: ["El máximo de entradas no puede ser menor que el mínimo."],
      initial: ["«Al empezar» debe estar entre el mínimo y el máximo."],
    })
    const table = { ...list, shape: "rows", entry: undefined, same_count_as: undefined }
    expect(await schemaErrors(tableDesignSchema(table), table)).toEqual({ columns: ["Agregue al menos una columna."] })
    const odd = { ...list, shape: "otra", entry: { max_length: 10 }, same_count_as: null }
    expect(Object.keys(await schemaErrors(tableDesignSchema(odd), odd))).toEqual(["shape", "columns"])
  })

  it("sends the header style and the catalog columns only when they are on", async () => {
    const books = {
      ...draft, initial: "1", band: "#E1E9F4", catalog: true, header: { background: "#4F81BD", color: "#FFFFFF", size: " 9 ", bold: false },
      columns: [
        { ...draft.columns[0], width: "", catalog: "author" },
        { ...draft.columns[0], key: "titulo", title: "Título", width: "", catalog: "" },
        { ...draft.columns[1], width: "", catalog: "title" },
      ],
    }
    const design = tableDesignerSchema.parse(books)
    expect(design.header).toEqual({ background: "#4F81BD", color: "#FFFFFF", size: 9, bold: false })
    expect(design.columns.map((column) => ("catalog" in column ? column.catalog : null))).toEqual(["author", null, null])
    expect(await schemaErrors(tableDesignSchema(design), design)).toEqual({})
    const off = tableDesignerSchema.parse({ ...books, catalog: false, header: null })
    expect(off).not.toHaveProperty("header")
    expect(off.columns.some((column) => "catalog" in column)).toBe(false)
    expect(tableDesignerSchema.parse({ ...draft, header: { background: null, color: null, size: "", bold: null } }).header).toEqual({ background: null, color: null, size: null, bold: null })
  })

  it("asks for a column for the catalog and does not repeat a book field", () => {
    const issues = (value: unknown) => tableDesignerSchema.safeParse(value).error?.issues.map((issue) => [issue.path.join("."), issue.message])
    expect(issues({ ...draft, initial: "1", catalog: true })).toEqual([["catalog", "Elija qué dato del libro va en al menos una columna."]])
    const twice = { ...draft, initial: "1", catalog: true, columns: [{ ...draft.columns[0], catalog: "title" }, { ...draft.columns[0], key: "otro", catalog: "title" }] }
    expect(issues(twice)).toEqual([["columns.1.catalog", "Ese dato del libro ya va en otra columna."]])
  })

  it("sends options as columns, their grouped header and mark only when the switch is on", async () => {
    const choice = { ...draft.columns[2], width: "", options: [{ value: "alta", label: "ALTA (A)" }, { value: "baja", label: "BAJA (B)" }] }
    const grouped = {
      ...draft, initial: "1",
      header: { background: null, color: null, size: "9", bold: null, sub_size: " 7 " },
      columns: [{ ...draft.columns[0] }, { ...choice, option_columns: true, heading: "  Nivel de contribución ", display: "círculo" as const }],
    }
    const design = tableDesignerSchema.parse(grouped)
    expect(design.header).toEqual({ background: null, color: null, size: 9, bold: null, sub_size: 7 })
    expect(design.columns[1]).toEqual({ title: "Lugar", type: "choice", width: null, required: false, options: [{ value: "alta", label: "ALTA (A)" }, { value: "baja", label: "BAJA (B)" }], option_columns: true, heading: "Nivel de contribución", display: "círculo" })
    expect(await schemaErrors(tableDesignSchema(design), design)).toEqual({})
    const plain = tableDesignerSchema.parse({ ...grouped, header: { ...grouped.header, sub_size: "" }, columns: [grouped.columns[0], { ...grouped.columns[1], heading: "", display: "marca" as const }] })
    expect(plain.header).toEqual({ background: null, color: null, size: 9, bold: null })
    expect(plain.columns[1]).toEqual({ title: "Lugar", type: "choice", width: null, required: false, options: choice.options, option_columns: true })
    const off = tableDesignerSchema.parse({ ...grouped, columns: [grouped.columns[0], { ...grouped.columns[1], option_columns: false }] })
    expect(off.columns[1]).toEqual({ title: "Lugar", type: "choice", width: null, required: false, options: choice.options })
    expect(off.header).toEqual({ background: null, color: null, size: 9, bold: null })
  })

  it("explains in Spanish what is wrong with options as columns", async () => {
    const table = {
      kind: "perfil", label: "Perfil", list: "filas", item: "resultado", min: 1, max: 5, initial: 1, band: null,
      header: { background: null, color: null, size: 9, bold: null, sub_size: 5 },
      columns: [{ title: "Nivel", type: "choice", options: [{ label: "Alta" }], width: null, required: false, display: "estrella", option_columns: "sí", heading: 3 }],
    }
    expect(await schemaErrors(tableDesignSchema(table), table)).toEqual({
      "header.sub_size": ["El tamaño de letra de las opciones va de 6 a 72 puntos, en pasos de 0,5."],
      "columns.0.display": ["Elija cómo marca el docente: con una X o con un círculo."],
      "columns.0.option_columns": ["El campo opciones como columnas debe ser verdadero o falso."],
      "columns.0.heading": ["El campo encabezado agrupado debe ser una cadena de texto."],
    })
    const text = { ...table, header: null, columns: [{ title: "Tema", type: "text", max_length: 100, width: null, required: false, display: "estrella", option_columns: "sí", heading: 3 }] }
    expect(await schemaErrors(tableDesignSchema(text), text)).toEqual({})
  })

  it("explains in Spanish what is wrong with the header style and the catalog", async () => {
    const table = {
      kind: "libros", label: "Libros", list: "libros", item: "libro", min: 1, max: 5, initial: 1, band: null,
      header: { background: "azul", color: "#FFF", size: 9.3, bold: "no" },
      columns: [
        { title: "Autor", type: "text", max_length: 100, width: null, required: false, catalog: "autor" },
        { title: "Título", type: "text", max_length: 100, width: null, required: false, catalog: "title" },
        { title: "Otro", type: "text", max_length: 100, width: null, required: false, catalog: "title" },
        { title: "Horas", type: "number", maximum: 10, decimals: 0, width: null, required: false, catalog: "nada" },
      ],
    }
    expect(await schemaErrors(tableDesignSchema(table), table)).toEqual({
      "header.background": ["Elija un color válido para el fondo del encabezado."],
      "header.color": ["Elija un color válido para la letra del encabezado."],
      "header.size": ["El tamaño de letra del encabezado va de 6 a 72 puntos, en pasos de 0,5."],
      "header.bold": ["El campo negrita del encabezado debe ser verdadero o falso."],
      "columns.0.catalog": ["Elija un dato del libro de la lista."],
      "columns.1.catalog": ["Ese dato del libro ya va en otra columna."],
      "columns.2.catalog": ["Ese dato del libro ya va en otra columna."],
    })
    const plain = { ...table, header: { background: null, color: null, size: 72, bold: true }, columns: table.columns.slice(1, 2) }
    expect(await schemaErrors(tableDesignSchema(plain), plain)).toEqual({})
    expect(await schemaErrors(tableDesignSchema({ ...plain, header: "azul" }), { ...plain, header: "azul" })).toEqual({ header: ["El campo estilo del encabezado debe ser una lista."] })
  })
  it("checks a fixed table the admin writes and explains each problem in Spanish", async () => {
    const fixed = {
      kind: "evaluacion",
      label: "Indicadores",
      shape: "fixed",
      tables: [{ when: { variable: "horas_practicas", zero: false }, rows: [{ cells: [{ text: "INDICADORES", header: true, colspan: 2, width: [200, 140], background: "#4F81BD", color: "#FFFFFF", align: "center", bold: true, size: 9 }] }, { cells: [{ text: "Total" }, { variable: "horas_practicas" }] }] }],
    }
    expect(await schemaErrors(tableDesignSchema(fixed), fixed)).toEqual({})
    const wrong = {
      ...fixed,
      tables: [
        { when: { variable: "", zero: "no" }, rows: [{ cells: [{ text: "x", colspan: 0, width: [5000], background: "azul", align: "arriba", size: 100, bold: "si" }] }] },
        { when: null, rows: [] },
      ],
    }
    expect(await schemaErrors(tableDesignSchema(wrong), wrong)).toEqual({
      "tables.0.when": ["Elija el dato del sistema y cuándo se muestra la tabla."],
      "tables.0.rows.0.cells.0.colspan": ["El campo columnas combinadas debe ser al menos 1."],
      "tables.0.rows.0.cells.0.width.0": ["El campo ancho de la columna no debe ser mayor que 1200."],
      "tables.0.rows.0.cells.0.background": ["Elija un color válido para el fondo de la celda."],
      "tables.0.rows.0.cells.0.align": ["Elija la alineación de la celda de la lista."],
      "tables.0.rows.0.cells.0.bold": ["El campo negrita de la celda debe ser verdadero o falso."],
      "tables.0.rows.0.cells.0.size": ["El tamaño de letra de la celda va de 6 a 72 puntos, en pasos de 0,5."],
      "tables.1.rows": ["Agregue al menos una fila a la tabla."],
    })
    expect(await schemaErrors(tableDesignSchema({ ...fixed, tables: [] }), { ...fixed, tables: [] })).toEqual({ tables: ["Agregue al menos una tabla."] })
  })

  it("checks the teacher questions of a fixed table and the cells that show them", async () => {
    const questions = [
      { key: "answer", title: "Estudiantes con discapacidad", type: "choice", options: [{ value: "si", label: "Sí" }, { value: "no", label: "No" }] },
      { key: "type", title: "Tipo de discapacidad", type: "text", max_length: 500, multiline: false, show_if: { question: "answer", equals: "si" } },
    ]
    const cells = [{ question: "answer", option: "si" }, { parts: [{ text: "Tipo: " }, { question: "type" }, { variable: "nombre_docente" }] }]
    const asked = { kind: "identificacion", label: "Identificación", shape: "fixed", group: "disability", questions, tables: [{ when: null, rows: [{ cells }] }] }
    expect(await schemaErrors(tableDesignSchema(asked), asked)).toEqual({})
    const wrong = {
      ...asked,
      group: "Grupo",
      questions: [
        { key: "answer", title: "", type: "choice", options: [] },
        { key: "type", title: "Tipo", type: "fecha" },
        { key: "detalle", title: "Detalle", type: "text", show_if: { question: "nada", equals: "si" } },
        { key: "otro", title: "Otro", type: "text", max_length: 10, show_if: { question: "detalle", equals: "x" } },
      ],
      tables: [{ when: null, rows: [{ cells: [{ question: "nada" }, { question: "otro", option: "si" }, { parts: [{ text: "a", variable: "nombre_docente" }, {}] }, { parts: [] }] }] }],
    }
    expect(await schemaErrors(tableDesignSchema(wrong), wrong)).toEqual({
      group: ["El formato del campo nombre interno de las preguntas no es válido."],
      "questions.0.title": ["Escriba la pregunta."],
      "questions.0.options": ["Agregue al menos una opción."],
      "questions.1.type": ["Elija el tipo de respuesta de la lista."],
      "questions.2.max_length": ["El campo máximo de caracteres es obligatorio."],
      "questions.2.show_if": ["Elija una pregunta con opciones de esta tabla y la respuesta con la que se muestra."],
      "questions.3.show_if": ["Elija una pregunta con opciones de esta tabla y la respuesta con la que se muestra."],
      "tables.0.rows.0.cells.0.question": ["Elija una pregunta de esta tabla."],
      "tables.0.rows.0.cells.1.option": ["Elija una opción de esa pregunta."],
      "tables.0.rows.0.cells.2.parts.0": ["Cada parte de la celda lleva un texto, un dato del sistema o una respuesta."],
      "tables.0.rows.0.cells.2.parts.1": ["Cada parte de la celda lleva un texto, un dato del sistema o una respuesta."],
      "tables.0.rows.0.cells.3.parts": ["Agregue al menos una parte a la celda."],
    })
  })

  it("sends the teacher questions of a fixed table with their saved messages", () => {
    const tables = [{ when: null, rows: [{ cells: [{ question: "answer", option: "si" }] }] }]
    const questions = [{ key: "answer", title: "¿Apoyo?", type: "choice" as const, options: [{ value: "si", label: "Sí" }, { value: "no", label: "No" }] }]
    const extras = { question_errors: { answer: { message: "Elija sí o no.", signature: {} } } }
    const parsed = tableDesignerSchema.parse({ kind: "apoyo", label: "Apoyo", list: "", item: "", min: "", max: "", initial: "", band: null, columns: [], shape: "fixed", tables, group: "disability", questions, extras })
    expect(parsed).toEqual({ kind: "apoyo", label: "Apoyo", shape: "fixed", tables, columns: [], group: "disability", questions, extras })
  })

  it("sends a fixed table as it is, without rows the teacher adds", () => {
    const tables = [{ when: { variable: "horas_practicas", zero: false }, rows: [{ cells: [{ text: "A", header: true }] }] }]
    const parsed = tableDesignerSchema.parse({ kind: "evaluacion", label: " Indicadores ", list: "", item: "", min: "", max: "", initial: "", band: null, columns: [], shape: "fixed", tables })
    expect(parsed).toEqual({ kind: "evaluacion", label: "Indicadores", shape: "fixed", tables, columns: [] })
  })
})
