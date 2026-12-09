// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { phpShape, type PhpRecord } from "./phpValues"
import { fakeTemplateStore, goldenTemplate, TEMPLATE_ID, type FakeTemplateWorld } from "./testing"
import { designTemplateTable, templateIndex, templateShow, type TemplateBuilderDeps, type TemplateLock } from "./templateBuilder"
import { institutionUrl } from "./institutionalLogos"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const POINTER = "Para cambiarla use la pestaña «Código»."

let world: FakeWorld
let templates: FakeTemplateWorld
let lock: TemplateLock | null
let changedDuringPause: boolean

const deps = (): TemplateBuilderDeps => ({
  bridge: fakeDeps(world),
  store: fakeTemplateStore(templates),
  locks: { processLock: async () => lock, changedDuringPause: async () => changedDuringPause },
})

const index = () => templateIndex(apiRequest("/api/v1/admin/template", { cookie }), deps())
const show = (id = TEMPLATE_ID) => templateShow(apiRequest(`/api/v1/admin/template/${id}`, { cookie }), id, deps())
const design = (body: unknown, id = TEMPLATE_ID) =>
  designTemplateTable(
    new Request(`http://localhost:3000/api/v1/admin/template/${id}/blocks/design`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        referer: "http://localhost:3000/administracion/plantilla",
        cookie,
        "x-csrf-token": golden.csrfToken,
      },
      body: JSON.stringify(body),
    }),
    id,
    deps(),
  )

async function json(response: Response): Promise<{ status: number; body: PhpRecord }> {
  return { status: response.status, body: JSON.parse(await response.text()) as PhpRecord }
}

function asRole(role: string) {
  world.assignments = [makeAssignment({ role })]
}

function practices(): PhpRecord {
  return {
    kind: "practicas",
    new: true,
    label: "Prácticas de laboratorio",
    list: "practicas",
    item: "práctica",
    min: 1,
    max: 10,
    initial: 2,
    band: null,
    columns: [
      { title: "Tema", type: "text", max_length: 200, multiline: false, width: 200, required: true },
      { title: "Modalidad", type: "choice", options: [{ label: "Presencial" }, { label: "Virtual" }], width: null, required: false },
      { title: "Horas", type: "number", maximum: 99, decimals: 0, width: null, required: false },
    ],
  }
}

async function booksDesign(): Promise<PhpRecord> {
  const designs = (await json(await show())).body.blockDesigns as Record<string, PhpRecord>
  return structuredClone(designs.bibliografia.design as PhpRecord)
}

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
    users: [makeUser()],
    assignments: [],
  }
  asRole("administrador")
  templates = { template: goldenTemplate(), values: [] }
  lock = null
  changedDuringPause = false
})

describe("GET admin/template and admin/template/{template}", () => {
  it("returns the builder of the institutional template to the administrator", async () => {
    const response = await show()
    const { status, body } = await json(response.clone())
    expect(status).toBe(200)
    expect(Object.keys(body)).toEqual(["processLock", "processLockDetail", "templateChangedDuringPause", "variables", "presets", "definition", "blockDesigns", "logos", "template"])
    expect([body.processLock, body.processLockDetail, body.templateChangedDuringPause]).toEqual([null, null, false])
    const template = body.template as PhpRecord
    expect(Object.keys(template)).toEqual(["id", "name", "appearance", "layout", "layoutOptions", "titleBlock", "sections"])
    expect([template.id, template.name, (template.titleBlock as PhpRecord).text]).toEqual([TEMPLATE_ID, "Plantilla institucional de sílabo", "PROGRAMA DE ASIGNATURA (SÍLABO)"])
    expect(body.logos).toEqual({
      institution: await institutionUrl(apiRequest("/api/v1/admin/template")),
      faculty: expect.stringMatching(/\/images\/silabo\/facultad\.jpeg\?v=\d+$/),
      institution_size: { width: 1012, height: 190 },
      faculty_size: { width: 600, height: 180 },
    })
    expect(await (await index()).text()).toBe(await response.text())
  })

  it("opens the official tables in the designer or says why they cannot", async () => {
    const designs = (await json(await show())).body.blockDesigns as Record<string, PhpRecord>
    const books = designs.bibliografia.design as PhpRecord
    const columns = books.columns as PhpRecord[]
    expect(designs.bibliografia.reason).toBeNull()
    expect([books.label, books.list, books.item, books.min, books.max, books.initial]).toEqual(["Bibliografía", "libros", "libro", 1, 40, 1])
    expect(columns.map((column) => column.title)).toEqual(["Autor", "Título", "Año", "Ciudad", "Editorial", "ISBN", "Código"])
    expect([columns[1].type, columns[1].max_length, columns[1].multiline, columns[1].width, columns[1].required]).toEqual(["text", 1000, false, null, true])
    expect(columns[0].required).toBe(false)
    expect(designs.unidades.design).toBeNull()
    expect(designs.unidades.reason).toBe(`Tiene listas o grupos dentro de cada fila. ${POINTER}`)
    expect(designs.identificacion.reason).toBeNull()
    expect(designs.identificacion.design).toMatchObject({ kind: "identificacion", shape: "fixed", group: "disability", questions: [{ key: "answer", type: "choice" }, { key: "type" }, { key: "description" }] })
    expect(designs.evaluacion.reason).toBeNull()
    expect(designs.evaluacion.design).toMatchObject({ kind: "evaluacion", shape: "fixed", tables: [{ when: { variable: "horas_practicas", zero: false } }, { when: { variable: "horas_practicas", zero: true } }] })
  })

  it("reports the active process lock and template changes during a pause", async () => {
    lock = { period: "2026-1", deliveryOn: "2026-12-01" }
    changedDuringPause = true
    const { body } = await json(await show())
    expect(body.processLock).toBe("Proceso activo")
    expect(body.processLockDetail).toEqual({ scope: "process", period: "2026-1", delivery_on: "2026-12-01" })
    expect(body.templateChangedDuringPause).toBe(true)
  })

  it("answers without a template when none exists", async () => {
    templates.template = null
    lock = { period: null, deliveryOn: "2026-12-01" }
    expect(await (await index()).text()).toBe(
      JSON.stringify({ processLock: "Proceso activo", processLockDetail: { scope: "process", period: null, delivery_on: "2026-12-01" }, template: null }),
    )
  })

  it("does not let a non-administrator manage templates", async () => {
    asRole("coordinador")
    expect([(await index()).status, await (await index()).text()]).toEqual([403, FORBIDDEN])
    expect([(await show()).status, await (await show()).text()]).toEqual([403, FORBIDDEN])
  })

  it("answers Laravel's model 404 for unknown templates", async () => {
    const unknown = await show("0199a1c5-0000-7000-8000-000000000999")
    expect({ status: unknown.status, text: await unknown.text() }).toEqual({ status: 404, text: MISSING_RECORD })
  })
})

describe("POST admin/template/{template}/blocks/design", () => {
  it("designs a list the teacher fills with entries, without columns", async () => {
    const list = { kind: "metas", new: true, label: "Metas", list: "metas", item: "meta", min: 1, max: 6, initial: 2, band: null, shape: "entries", entry: { max_length: 500, multiline: true, help: "Escriba una meta." }, same_count_as: "objetivos_especificos/objetivos" }
    const { status, body } = await json(await design(list))
    expect(status).toBe(200)
    const definition = body.definition as PhpRecord
    expect(definition.value).toEqual({ metas: { type: "array", title: "meta", minItems: 1, maxItems: 6, initial: 2, items: { type: "string", maxLength: 500, multiline: true, help: "Escriba una meta." }, sameCountAs: "objetivos_especificos/objetivos" } })
    expect(body.initial).toEqual({ metas: ["", ""] })
    expect(body.design).toMatchObject({ shape: "entries", entry: { max_length: 500, multiline: true, help: "Escriba una meta." }, same_count_as: "objetivos_especificos/objetivos", columns: [] })
  })

  it("designs a fixed table the admin writes, with merged cells, system data and a condition", async () => {
    const tables = [{ when: { variable: "horas_practicas", zero: false }, rows: [{ cells: [{ text: "HORAS", header: true, colspan: 2, width: [120, 80], background: "#4F81BD", color: "#FFFFFF", align: "center", bold: true, size: 9 }] }, { cells: [{ text: "Prácticas" }, { variable: "horas_practicas" }] }] }]
    const { status, body } = await json(await design({ kind: "horas_fijas", new: true, label: "Horas", shape: "fixed", tables }))
    expect(status).toBe(200)
    const definition = body.definition as PhpRecord
    expect(definition.value).toEqual([])
    expect((definition.layout as PhpRecord[])[0].attrs).toEqual({ when: { variable: "horas_practicas", zero: false } })
    expect(body.design).toEqual({ kind: "horas_fijas", label: "Horas", shape: "fixed", tables, columns: [] })
    expect(body.initial).toEqual([])
  })

  it("designs a fixed table with a yes/no question and an answer shown only with «sí»", async () => {
    const questions = [
      { key: "pregunta_1", title: "Estudiantes con discapacidad", type: "choice", options: [{ value: "si", label: "Sí" }, { value: "no", label: "No" }] },
      { key: "pregunta_2", title: "Tipo de discapacidad", type: "text", max_length: 500, multiline: false, show_if: { question: "pregunta_1", equals: "si" } },
    ]
    const tables = [{ when: null, rows: [{ cells: [{ text: "Sí" }, { question: "pregunta_1", option: "si" }, { parts: [{ text: "Tipo: " }, { question: "pregunta_2" }] }] }] }]
    const { status, body } = await json(await design({ kind: "apoyos", new: true, label: "Apoyos", shape: "fixed", questions, tables }))
    expect(status).toBe(200)
    const value = (body.definition as PhpRecord).value as PhpRecord
    expect(value).toEqual({ preguntas: { type: "object", properties: { pregunta_1: { type: "string", title: "Estudiantes con discapacidad", oneOf: [{ const: "si", title: "Sí" }, { const: "no", title: "No" }] }, pregunta_2: { type: "string", title: "Tipo de discapacidad", keep_if: { value: "pregunta_1", equals: "si" }, maxLength: 500, multiline: false } } } })
    expect(body.design).toMatchObject({ kind: "apoyos", shape: "fixed", group: "preguntas", questions, tables })
    expect(body.initial).toEqual({ preguntas: { pregunta_1: null, pregunta_2: "" } })
  })

  it("explains in Spanish what is wrong with a fixed table", async () => {
    const tables = [{ when: { variable: "horas_practicas" }, rows: [{ cells: [{ text: "A", background: "rojo" }] }] }]
    const { status, body } = await json(await design({ kind: "horas_fijas", new: true, label: "Horas", shape: "fixed", tables }))
    expect(status).toBe(422)
    expect(body.errors).toEqual({
      "tables.0.when": ["Elija el dato del sistema y cuándo se muestra la tabla."],
      "tables.0.rows.0.cells.0.background": ["Elija un color válido para el fondo de la celda."],
    })
  })

  it("asks for a valid list to keep the same count", async () => {
    const list = { kind: "metas", new: true, label: "Metas", list: "metas", item: "meta", min: 1, max: 6, initial: 1, band: null, shape: "entries", entry: { max_length: 0, multiline: false, help: null }, same_count_as: "Objetivos" }
    const { status, body } = await json(await design(list))
    expect(status).toBe(422)
    expect(body.errors).toEqual({
      "entry.max_length": ["El campo máximo de caracteres debe ser al menos 1."],
      same_count_as: ["Elija una lista anterior para «Misma cantidad que otra lista»."],
    })
  })

  it("designs a new table with a styled header that the library catalog fills", async () => {
    const styled: PhpRecord = { ...practices(), header: { background: "#4F81BD", color: "#FFFFFF", size: 9, bold: false }, band: "#E1E9F4" }
    const columns = styled.columns as PhpRecord[]
    columns[0].catalog = "title"
    columns.push({ title: "Autor", type: "text", max_length: 300, multiline: false, width: null, required: false, catalog: "author" })
    const { status, body } = await json(await design(styled))
    expect(status).toBe(200)
    const definition = body.definition as PhpRecord
    expect(definition.catalog).toEqual({ list: "practicas", map: { title: "tema", author: "autor" } })
    const header = ((definition.layout as PhpRecord[])[0].content as PhpRecord[])[0].content as PhpRecord[]
    expect(header[0].attrs).toMatchObject({ backgroundColor: "#4F81BD", textColor: "#FFFFFF", bold: false })
    expect(((header[0].content as PhpRecord[])[0].content as PhpRecord[])[0]).toEqual({ type: "text", text: "Tema", marks: [{ type: "textStyle", attrs: { fontSize: 9 } }] })
    expect(body.design).toMatchObject({ band: "#E1E9F4", header: { background: "#4F81BD", color: "#FFFFFF", size: 9, bold: false }, extras: { catalog: { list: "practicas", map: { title: "tema", author: "autor" } } } })
    const invalid = await json(await design({ ...styled, header: { background: "azul", color: null, size: 100, bold: null } }))
    expect(invalid.status).toBe(422)
    expect(invalid.body.errors).toEqual({
      "header.background": ["Elija un color válido para el fondo del encabezado."],
      "header.size": ["El tamaño de letra del encabezado va de 6 a 72 puntos, en pasos de 0,5."],
    })
  })

  it("designs a new table whose choice shows each option as a column under a grouped header", async () => {
    const grouped: PhpRecord = { ...practices(), header: { background: null, color: null, size: 9, bold: null, sub_size: 7 } }
    const columns = grouped.columns as PhpRecord[]
    columns[1] = { ...columns[1], option_columns: true, heading: "Modalidad de la práctica", display: "círculo" }
    const { status, body } = await json(await design(grouped))
    expect(status).toBe(200)
    const definition = body.definition as PhpRecord
    expect(((definition.value as PhpRecord).practicas as PhpRecord).items).toMatchObject({ properties: { modalidad: { display: "círculo" } } })
    const rows = (definition.layout as PhpRecord[])[0].content as PhpRecord[]
    const texts = (row: PhpRecord): unknown[] => (row.content as PhpRecord[]).map((cell) => (((cell.content as PhpRecord[])[0].content as PhpRecord[])[0] as PhpRecord).text)
    expect(texts(rows[0])).toEqual(["Tema", "Modalidad de la práctica", "Horas"])
    expect(texts(rows[1])).toEqual(["Presencial", "Virtual"])
    expect((rows[0].content as PhpRecord[]).map((cell) => [(cell.attrs as PhpRecord).colspan, (cell.attrs as PhpRecord).rowspan])).toEqual([[1, 2], [2, 1], [1, 2]])
    expect(body.design).toMatchObject({ header: { size: 9, sub_size: 7 }, columns: [{}, { option_columns: true, heading: "Modalidad de la práctica", display: "círculo" }, {}] })
    const invalid = await json(await design({ ...grouped, header: { ...(grouped.header as PhpRecord), sub_size: 2 }, columns: [columns[0], { ...columns[1], display: "estrella", option_columns: "sí", heading: "x".repeat(301) }, columns[2]] }))
    expect(invalid.status).toBe(422)
    expect(invalid.body.errors).toEqual({
      "header.sub_size": ["El tamaño de letra de las opciones va de 6 a 72 puntos, en pasos de 0,5."],
      "columns.1.display": ["Elija cómo marca el docente: con una X o con un círculo."],
      "columns.1.option_columns": ["El campo opciones como columnas debe ser verdadero o falso."],
      "columns.1.heading": ["El campo encabezado agrupado no debe tener más de 300 caracteres."],
    })
  })

  it("designs a new table", async () => {
    const { status, body } = await json(await design(practices()))
    expect(status).toBe(200)
    expect(Object.keys(body)).toEqual(["kind", "definition", "design", "initial"])
    const result = body.design as PhpRecord
    const columns = result.columns as PhpRecord[]
    expect(body.kind).toBe("practicas")
    expect(columns.map((column) => column.key)).toEqual(["tema", "modalidad", "horas"])
    expect(columns[1].options).toEqual([
      { value: "presencial", label: "Presencial" },
      { value: "virtual", label: "Virtual" },
    ])
    expect((body.initial as PhpRecord).practicas).toEqual([
      { tema: "", modalidad: null, horas: "" },
      { tema: "", modalidad: null, horas: "" },
    ])
    const definition = body.definition as PhpRecord
    expect(definition.rules).toEqual([
      { code: "tema_obligatoria", on: "submit", message: "Llene «Tema» en cada práctica: {detail}.", checks: [{ filled: "practicas.*.tema", equals: { count: "practicas" }, label: "Tema" }] },
    ])
    const layout = definition.layout as PhpRecord[]
    expect((((layout[0].content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord).colwidth).toEqual([200])
  })

  it("edits the columns, types and row limits of an official table", async () => {
    const books = await booksDesign()
    const columns = books.columns as PhpRecord[]
    books.max = 20
    columns[2].title = "Año de publicación"
    columns[3].width = 120
    columns.push({ title: "Enlace", type: "text", max_length: 300, multiline: false, width: null, required: true })
    const { status, body } = await json(await design(books))
    expect(status).toBe(200)
    const definition = body.definition as PhpRecord
    const list = (definition.value as PhpRecord).libros as PhpRecord
    const properties = (list.items as PhpRecord).properties as Record<string, PhpRecord>
    expect([list.minItems, list.maxItems, list.initial]).toEqual([1, 20, 1])
    expect(list).not.toHaveProperty("errorMessage")
    expect(properties.autor.errorMessage).toBe("El dato «Autor» del libro supera los 1000 caracteres.")
    expect(properties.anio).not.toHaveProperty("errorMessage")
    expect(properties.enlace).toEqual({ type: "string", title: "Enlace", maxLength: 300, multiline: false })
    expect((definition.rules as PhpRecord[]).map((rule) => rule.code)).toEqual(["libros_sin_titulo", "enlace_obligatoria"])
    expect((definition.rules as PhpRecord[])[0].hint).toBe("Cada libro necesita su título para poder enviar")
    expect(((definition.catalog as PhpRecord).map as PhpRecord).format).toBe("codigo")
  })

  it("designs an untouched table back to the same definition, with plain headers that take the document colour", async () => {
    const { body } = await json(await design(await booksDesign()))
    const styled = JSON.stringify(phpShape(goldenTemplate().definition!.blocks.bibliografia))
    expect(styled).toContain('"backgroundColor":"#C3D4EA","textColor":null,"textAlign":null,"bold":true')
    expect(JSON.stringify(phpShape(body.definition))).toBe(styled.replaceAll('"backgroundColor":"#C3D4EA","textColor":null,"textAlign":null,"bold":true', '"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null'))
  })

  it("says in Spanish what is wrong with a design", async () => {
    const broken = practices()
    const columns = broken.columns as PhpRecord[]
    columns[0].title = ""
    columns[1].options = []
    broken.max = 0
    const invalid = await json(await design(broken))
    expect(invalid.status).toBe(422)
    const errors = invalid.body.errors as Record<string, string[]>
    expect(errors["columns.0.title"]).toEqual(["Escriba el nombre de la columna."])
    expect(errors["columns.1.options"]).toEqual(["Agregue al menos una opción."])
    expect(errors.max).toBeDefined()
    expect(((await json(await design({ ...practices(), min: 5, max: 3, initial: 3 }))).body.errors as Record<string, string[]>).max[0]).toBe(
      "El máximo de filas no puede ser menor que el mínimo.",
    )
    expect(((await json(await design({ ...practices(), kind: "bibliografia", new: true }))).body.errors as Record<string, string[]>).kind[0]).toBe(
      "Ya existe una tabla con ese nombre interno.",
    )
    const books = await booksDesign()
    books.columns = (books.columns as PhpRecord[]).filter((column) => column.key !== "isbn")
    const withoutIsbn = await json(await design(books))
    expect([withoutIsbn.status, (withoutIsbn.body.errors as Record<string, string[]>).definition[0]]).toEqual([
      422,
      "blocks.bibliografia.catalog.map.isbn: debe ser una columna de texto de la lista.",
    ])
  })

  it("keeps new columns and options where they were added", async () => {
    const books = await booksDesign()
    const columns = books.columns as PhpRecord[]
    columns.splice(3, 0, { title: "Edición", type: "choice", options: [{ label: "Primera" }, { value: "segunda", label: "Segunda" }, { label: "Tercera" }], width: null, required: false })
    columns.unshift({ title: "Orden", type: "number", maximum: 99, decimals: 0, width: null, required: false })
    const { status, body } = await json(await design(books))
    expect(status).toBe(200)
    const properties = (((body.definition as PhpRecord).value as PhpRecord).libros as PhpRecord).items as PhpRecord
    expect(Object.keys(properties.properties as PhpRecord)).toEqual(["orden", "autor", "titulo", "anio", "edicion", "ciudad", "editorial", "isbn", "codigo"])
    expect((((properties.properties as PhpRecord).edicion as PhpRecord).oneOf as PhpRecord[]).map((option) => option.const)).toEqual(["primera", "segunda", "tercera"])
  })

  it("lets two choice columns share options but not repeat them in one column", async () => {
    const yesNo = [{ label: "Sí" }, { label: "No" }]
    const shared = { ...practices(), columns: [
      { title: "Asistió", type: "choice", options: yesNo, width: null, required: false },
      { title: "Aprobó", type: "choice", options: yesNo, width: null, required: false },
    ] }
    expect((await design(shared)).status).toBe(200)
    ;(shared.columns[1] as PhpRecord).options = [{ label: "Sí" }, { label: "sí " }]
    const { status, body } = await json(await design(shared))
    const errors = body.errors as Record<string, string[]>
    expect([status, errors["columns.1.options.1.label"]]).toEqual([422, ["La opción está repetida."]])
    expect(errors).not.toHaveProperty("columns.0.options.0.label")
    expect(errors).not.toHaveProperty("columns.0.options.1.label")
  })

  it("does not change tables the designer cannot represent", async () => {
    const { status, body } = await json(await design({ ...practices(), kind: "unidades", new: false }))
    expect([status, (body.errors as Record<string, string[]>).kind[0]]).toEqual([
      422,
      `La tabla «Distribución y planificación de las unidades» no se puede cambiar desde el editor. ${POINTER}`,
    ])
  })

  it("only lets the administrator design tables", async () => {
    asRole("docente")
    const response = await design(practices())
    expect([response.status, await response.text()]).toEqual([403, FORBIDDEN])
  })
})
