// @vitest-environment node
import { describe, expect, it } from "vitest"
import { defineBlock } from "./blockDefinition"
import { documentLines } from "./documentHtml"
import { officialDefinition, officialSections } from "./officialTemplate"
import { phpShape, type PhpRecord } from "./phpValues"
import { buildTable, designWithKeys } from "./repeatableTable"
import { defineTemplate } from "./templateDefinition"
import { DraftRequest, exportedBlock, fieldDocument, prepareDraft, toRuntime } from "./templateDraft"
import { templateInSpanish } from "./templateSpanish"
import { RULE_CATALOG } from "./templateShortForm"
import type { SyllabusTemplate } from "./templatePresentation"
import { templateExport } from "./templateReads"
import { expandBlock, TemplateValidationError, type TemplateDefinition } from "./templateRuntime"
import { snapshotDefinition } from "../syllabus/snapshotDocuments"

const request = new Request("https://silabos.ueb.edu.ec/")

function officialTemplate(definition: TemplateDefinition = officialDefinition()): SyllabusTemplate {
  return {
    id: "01a1c5ba-10b4-7129-925f-6f0b8c3d2e11",
    modifiedAt: null,
    definition,
    sections: officialSections().map((section, s) => ({
      id: `section-${s}`,
      key: section.key,
      title: section.title,
      orientation: section.orientation,
      position: s + 1,
      blocks: section.fields.map((field, f) => ({
        id: `block-${s}-${f}`,
        key: field.key,
        title: field.label ?? field.key,
        position: f + 1,
        fields: [{ id: `field-${s}-${f}`, blockId: `block-${s}-${f}`, key: field.key, label: field.label ?? field.key, responsible: field.responsible, content: field.content }],
      })),
    })),
  }
}

function asJson(value: unknown): PhpRecord {
  return JSON.parse(JSON.stringify(phpShape(value))) as PhpRecord
}

function exported(definition: TemplateDefinition = officialDefinition()): PhpRecord {
  return asJson(templateExport(request, officialTemplate(definition), definition))
}

function imported(payload: PhpRecord, current: TemplateDefinition = officialDefinition()): TemplateDefinition {
  return new DraftRequest(prepareDraft(toRuntime(payload) as PhpRecord), current).definition()
}

function withoutFormat(value: unknown, keys: string[] = ["fontSize", "textOrientation"]): unknown {
  if (Array.isArray(value)) return value.map((item) => withoutFormat(item, keys))
  if (value === null || typeof value !== "object") return value
  const out: PhpRecord = Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)).map(([key, item]) => [key, withoutFormat(item, keys)]))
  if (Array.isArray(out.marks)) {
    const marks = (out.marks as PhpRecord[]).filter((mark) => mark.type !== "textStyle" || Object.keys((mark.attrs ?? {}) as PhpRecord).length > 0)
    if (marks.length > 0) out.marks = marks
    else delete out.marks
  }
  return out
}

function olderDefinition(): TemplateDefinition {
  return withoutFormat(officialDefinition(), ["fontSize", "textOrientation", "note", "help"]) as TemplateDefinition
}

function fullBlocks(definition: TemplateDefinition): PhpRecord {
  return Object.fromEntries(
    Object.entries(definition.blocks).map(([kind, raw]) => {
      const block = raw as PhpRecord
      const parts: PhpRecord = { label: block.label }
      for (const part of ["props", "value", "rules"]) {
        const value = block[part]
        if (!(Array.isArray(value) && value.length === 0) && !(typeof value === "object" && value !== null && Object.keys(value).length === 0)) parts[part] = value
      }
      if (block.catalog !== undefined) parts.catalog = block.catalog
      parts.layout = documentLines({ type: "doc", content: block.layout })
      return [kind, parts]
    }),
  )
}

function htmlExport(definition: TemplateDefinition = officialDefinition()): PhpRecord {
  const { colores: _colors, estilos: _styles, ...payload } = exported(definition)
  void _colors
  void _styles
  const variables = Object.keys(definition.variables)
  const sections = officialSections()
  return asJson({
    ...payload,
    documento: { ...(payload.documento as PhpRecord), colores: (templateInSpanish({ document: definition.document }).documento as PhpRecord).colores },
    tablas: Object.fromEntries(Object.entries(definition.blocks).map(([kind, block]) => [kind, exportedBlock(kind, block as PhpRecord, variables)])),
    secciones: (payload.secciones as PhpRecord[]).map((section, s) => ({
      ...section,
      campos: (section.campos as PhpRecord[]).map((field, f) => ({ ...field, contenido: documentLines(sections[s]!.fields[f]!.content) })),
    })),
  })
}

function blocksOf(payload: PhpRecord): Record<string, PhpRecord> {
  return payload.tablas as Record<string, PhpRecord>
}

function definitionErrors(work: () => unknown): string[] {
  try {
    work()
  } catch (error) {
    if (error instanceof TemplateValidationError) return Object.values(error.errors).flat()
    throw error
  }
  return []
}

function practicesBlock(variables: string[]): PhpRecord {
  const design = designWithKeys({
    kind: "practicas",
    label: "Prácticas de laboratorio",
    list: "practicas",
    item: "práctica",
    min: 1,
    max: 10,
    initial: 2,
    band: "#E1E9F4",
    columns: [
      { title: "Tema", type: "text", max_length: 200, multiline: false, width: 200, required: true },
      { title: "Modalidad", type: "choice", options: [{ label: "Presencial" }, { label: "Virtual" }], width: null, required: false },
      { title: "Horas", type: "number", maximum: 99, decimals: 0, width: null, required: false },
      { title: "Observación", type: "text", max_length: 1000, multiline: true, width: null, required: false },
    ],
  })
  return defineBlock("practicas", buildTable(design), variables)
}

describe("template JSON blocks in short form", () => {
  it("exports the official blocks in short form and imports them back to the identical definition", () => {
    const definition = officialDefinition()
    const payload = exported(definition)
    const blocks = blocksOf(payload)

    expect(Object.keys(blocks)).toEqual(["identificacion", "objetivos_especificos", "resultados_aprendizaje", "unidades", "evaluacion", "bibliografia", "contribucion_perfil"])
    for (const block of Object.values(blocks)) {
      expect(block).toHaveProperty("titulo")
      expect(block).not.toHaveProperty("label")
      expect(block).toHaveProperty("diseño")
    }
    expect(imported(payload)).toEqual(definition)
    expect(imported(payload).blocks).toEqual(definition.blocks)
  })

  it("names the known rules and writes the common column types with their defaults", () => {
    const blocks = blocksOf(exported())
    const units = blocks.unidades

    expect(units.reglas).toEqual(["unidades_sin_nombre", "unidades_sin_semanas", "horas_unidades_no_coinciden"])
    expect(blocks.bibliografia.reglas).toEqual(["libros_sin_titulo"])
    const list = (units.campos as PhpRecord).unidades as PhpRecord
    expect(list).toMatchObject({ tipo: "lista", titulo: "unidad", minimo: 1, maximo: 8, inicial: 4, mensaje_error: "La planificación admite de 1 a 8 unidades." })
    const columns = list.campos as PhpRecord
    expect(columns.nombre).toEqual({ tipo: "texto", titulo: "Nombre de la unidad", mensaje_error: "El nombre de la unidad supera los 1000 caracteres." })
    expect(columns.resultado).toEqual({
      tipo: "texto largo",
      titulo: "Resultados de aprendizaje",
      copiar_de: "resultados_aprendizaje/resultados",
      mensaje_error: "El resultado de aprendizaje supera los 1000 caracteres.",
    })
    const weeks = columns.semanas as PhpRecord
    expect(weeks).toMatchObject({ tipo: "lista", titulo: "semana", minimo: 0, maximo: 52, inicial: 4 })
    expect((weeks.campos as PhpRecord).acd_h).toEqual({ tipo: "horas", titulo: "ACD", mensaje_error: "Las horas por semana deben ser un número." })
    const disability = ((blocks.identificacion.campos as PhpRecord).disability as PhpRecord).campos as PhpRecord
    expect(disability.answer).toEqual({ tipo: "sí/no", titulo: "Estudiantes con discapacidad", mensaje_error: "La respuesta sobre estudiantes con discapacidad no es válida." })
    expect(disability.description).toEqual({
      tipo: "texto largo",
      titulo: "Breve descripción",
      max_caracteres: 500,
      mensaje_error: "El texto sobre discapacidad admite hasta 500 caracteres.",
      visible_si: { campo: "answer", es_igual_a: "si" },
    })
    expect(blocks.bibliografia.catalogo).toEqual({
      lista: "libros",
      columnas: { autor: "autor", titulo: "titulo", anio: "anio", ciudad: "ciudad", editorial: "editorial", isbn: "isbn", codigo: "codigo" },
    })
    expect(blocks.evaluacion).toEqual({ titulo: "Indicadores de evaluación por parcial", diseño: expect.any(Array) })
  })

  it("exports an admin-designed table in short form and imports it back to the same block", () => {
    const official = officialDefinition()
    const practices = practicesBlock(Object.keys(official.variables))
    const definition: TemplateDefinition = { ...official, blocks: { ...official.blocks, practicas: practices } }

    const block = blocksOf(exported(definition)).practicas
    const columns = ((block.campos as PhpRecord).practicas as PhpRecord).campos as PhpRecord

    expect(block.titulo).toBe("Prácticas de laboratorio")
    expect(columns.tema).toEqual({ tipo: "texto", titulo: "Tema", max_caracteres: 200 })
    expect(columns.modalidad).toEqual({ tipo: "opciones", titulo: "Modalidad", opciones: { presencial: "Presencial", virtual: "Virtual" } })
    expect(columns.horas).toEqual({ tipo: "número", titulo: "Horas", maximo: 99, decimales: 0 })
    expect(columns.observacion).toEqual({ tipo: "texto largo", titulo: "Observación" })
    expect((block.reglas as PhpRecord[])[0]).toMatchObject({ codigo: "tema_obligatoria", al: "enviar" })
    expect(imported(exported(definition), definition).blocks).toEqual(definition.blocks)
  })

  it("imports a JSON exported in the full form before the short form existed to the same definition", () => {
    const definition = officialDefinition()
    const practices = practicesBlock(Object.keys(definition.variables))
    const withTable: TemplateDefinition = { ...definition, blocks: { ...definition.blocks, practicas: practices } }
    const payload = { ...exported(withTable), tablas: asJson(fullBlocks(withTable)) }

    expect(withoutFormat(imported(payload, withTable))).toEqual(withoutFormat(withTable))
  })

  it("keeps a rule that differs from the catalog as a full object", () => {
    const official = officialDefinition()
    const units = official.blocks.unidades as PhpRecord
    const rules = [{ ...RULE_CATALOG.unidades_sin_semanas, message: "Falta una semana." }, ...(structuredClone(units.rules) as PhpRecord[]).filter((rule) => rule.code !== "unidades_sin_semanas")]
    const definition: TemplateDefinition = { ...official, blocks: { ...official.blocks, unidades: { ...units, rules } } }

    const reglas = blocksOf(exported(definition)).unidades.reglas as unknown[]

    expect(reglas[0]).toEqual({
      codigo: "unidades_sin_semanas",
      al: "enviar",
      mensaje: "Falta una semana.",
      ayuda: "Cada unidad necesita al menos una semana para poder enviar",
      comprobaciones: [{ etiqueta: "Unidades con semanas", llenos: "unidades.*.semanas", igual: { contar: "unidades" } }],
    })
    expect(reglas.slice(1)).toEqual(["unidades_sin_nombre", "horas_unidades_no_coinciden"])
    expect(imported(exported(definition), definition).blocks).toEqual(definition.blocks)
  })

  it("reports an invalid short form in Spanish with its path", () => {
    const variables = officialDefinition().variables
    const layout = ["<table>", "<tr data-repeat='{\"value\":\"filas\"}'><td><span data-slot='{\"value\":\"tema\"}'></span></td></tr>", "</table>"]
    const define = (block: PhpRecord) => definitionErrors(() => defineTemplate(toRuntime({ variables, blocks: { practicas: block } })))
    const table = (column: unknown, extra: PhpRecord = {}) => ({ titulo: "Prácticas", campos: { filas: { filas: "1-5", columnas: { tema: column }, ...extra } }, diseño: layout })

    expect(define({ ...table("texto"), campos: { filas: { filas: "ocho", columnas: { tema: "texto" } } } })).toEqual([
      "blocks.practicas.campos.filas.filas: escriba el mínimo y el máximo de filas, por ejemplo «1-8».",
    ])
    expect(define(table("fecha"))).toEqual(["blocks.practicas.campos.filas.columnas.tema: use «texto», «texto largo», «número», «horas» o «sí/no»."])
    expect(define(table({ titulo: "Tema", color: "rojo" }))).toEqual(["blocks.practicas.campos.filas.columnas.tema: clave desconocida «color»."])
    expect(define(table({ titulo: "x".repeat(301) }))).toEqual(["blocks.practicas.campos.filas.columnas.tema.titulo: escriba un texto de hasta 300 caracteres."])
    expect(define(table({ tipo: "número", decimales: 9 }))).toEqual(["blocks.practicas.campos.filas.columnas.tema.decimales: use un número entero de 0 a 6."])
    expect(define({ ...table("texto"), reglas: ["inventada"] })).toEqual([
      "blocks.practicas.reglas.0: «inventada» no es una regla conocida. Use unidades_sin_nombre, unidades_sin_semanas, horas_unidades_no_coinciden o libros_sin_titulo, o escriba la regla completa.",
    ])
    expect(define({ ...table("texto"), titulo: "" })).toEqual(["blocks.practicas.titulo: escriba el nombre del bloque (hasta 120 caracteres)."])
    expect(define({ ...table("texto"), diseño: null })).toEqual(["blocks.practicas.diseño: el diseño es una lista de líneas HTML o de nodos."])
    expect(define({ ...table("texto"), color: "rojo" })).toEqual(["blocks.practicas: clave desconocida «color». Use titulo, propiedades, campos, reglas, catalogo y diseño."])
  })

  it("reads and writes «numerar» on a number column, in both short forms, and rejects a value that is not true or false", () => {
    const variables = officialDefinition().variables
    const layout = ["<table>", "<tr data-repeat='{\"value\":\"filas\"}'><td><span data-slot='{\"value\":\"tema\"}'></span></td></tr>", "</table>"]
    const block = (column: unknown) => ({ titulo: "Prácticas", campos: { filas: { filas: "1-5", columnas: { tema: column } } }, diseño: layout })
    const define = (column: unknown) => defineTemplate(toRuntime({ variables, blocks: { practicas: block(column) } }))
    const column = (definition: TemplateDefinition) => (((definition.blocks.practicas as PhpRecord).value as PhpRecord).filas as { items: { properties: PhpRecord } }).items.properties.tema

    const notation = define({ tipo: "número", titulo: "Semana", maximo: 52, decimales: 0, numerar: true })
    expect(column(notation)).toEqual({ type: "number", title: "Semana", multipleOf: 1, maximum: 52, numbered: true })
    const leaf = define({ tipo: "número", max: 52, numerar: true })
    expect(column(leaf)).toEqual({ type: "number", multipleOf: 0.01, maximum: 52, numbered: true })
    expect(column(define({ tipo: "número", maximo: 52, decimales: 0 }))).toEqual({ type: "number", multipleOf: 1, maximum: 52 })

    const official = officialDefinition()
    const withTable = (definition: TemplateDefinition): TemplateDefinition => ({ ...official, blocks: { ...official.blocks, practicas: definition.blocks.practicas } })
    const columns = (definition: TemplateDefinition) => ((blocksOf(exported(withTable(definition))).practicas.campos as PhpRecord).filas as PhpRecord).campos as PhpRecord
    expect(columns(notation).tema).toEqual({ tipo: "número", titulo: "Semana", maximo: 52, decimales: 0, numerar: true })
    expect(imported(exported(withTable(notation)), withTable(notation)).blocks).toEqual(withTable(notation).blocks)
    expect(imported(exported(withTable(leaf)), withTable(leaf)).blocks).toEqual(withTable(leaf).blocks)

    expect(definitionErrors(() => define({ tipo: "número", maximo: 52, numerar: "sí" }))).toEqual(["blocks.practicas.campos.filas.columnas.tema.numerar: debe ser true o false."])
    expect(definitionErrors(() => define({ tipo: "número", numerar: 1 }))).toEqual(["blocks.practicas.campos.filas.columnas.tema.numerar: debe ser true o false."])
  })

  it("reads and writes «mostrar_como» on a choice column, in both short forms and in full form, and rejects another value", () => {
    const variables = officialDefinition().variables
    const layout = (option: string) => ["<table>", `<tr data-repeat='{"value":"filas"}'><td><span data-slot='{"value":"nivel","option":"${option}"}'></span></td></tr>`, "</table>"]
    const block = (column: unknown) => ({ titulo: "Niveles", campos: { filas: { filas: "1-5", columnas: { nivel: column } } }, diseño: layout(JSON.stringify(column).includes("sí/no") ? "si" : "alta") })
    const define = (column: unknown) => defineTemplate(toRuntime({ variables, blocks: { niveles: block(column) } }))
    const column = (definition: TemplateDefinition) => (((definition.blocks.niveles as PhpRecord).value as PhpRecord).filas as { items: { properties: PhpRecord } }).items.properties.nivel
    const options = { alta: "Alta", baja: "Baja" }
    const oneOf = [
      { const: "alta", title: "Alta" },
      { const: "baja", title: "Baja" },
    ]

    const notation = define({ tipo: "opciones", titulo: "Nivel", opciones: options, mostrar_como: "círculo" })
    expect(column(notation)).toEqual({ type: "string", title: "Nivel", oneOf, display: "círculo" })
    const leaf = define({ titulo: "Nivel", opciones: options, mostrar_como: "círculo" })
    expect(column(leaf)).toEqual({ type: "string", title: "Nivel", oneOf, display: "círculo" })
    const yesNo = define({ tipo: "sí/no", mostrar_como: "círculo" })
    expect(column(yesNo)).toMatchObject({ type: "string", display: "círculo" })
    expect(column(define({ tipo: "opciones", opciones: options, mostrar_como: "marca" }))).toEqual({ type: "string", oneOf })
    expect(column(define({ titulo: "Nivel", opciones: options }))).toEqual({ type: "string", title: "Nivel", oneOf })

    const official = officialDefinition()
    const withTable = (definition: TemplateDefinition): TemplateDefinition => ({ ...official, blocks: { ...official.blocks, niveles: definition.blocks.niveles } })
    const columns = (definition: TemplateDefinition) => ((blocksOf(exported(withTable(definition))).niveles.campos as PhpRecord).filas as PhpRecord).campos as PhpRecord
    expect(columns(notation).nivel).toEqual({ tipo: "opciones", titulo: "Nivel", opciones: options, mostrar_como: "círculo" })
    expect(columns(yesNo).nivel).toEqual({ tipo: "sí/no", mostrar_como: "círculo" })
    for (const definition of [notation, leaf, yesNo]) expect(imported(exported(withTable(definition)), withTable(definition)).blocks).toEqual(withTable(definition).blocks)
    expect(withoutFormat(imported(htmlExport(withTable(notation)), withTable(notation)).blocks)).toEqual(withoutFormat(withTable(notation).blocks))

    const plain = [`<p><span data-slot='{"value":"nivel"}'></span></p>`]
    const full = defineBlock("niveles", { label: "Niveles", value: { nivel: { type: "string", oneOf, display: "círculo" } }, layout: plain }, Object.keys(variables))
    expect((full.value as PhpRecord).nivel).toEqual({ type: "string", oneOf, display: "círculo" })

    const wrong = "blocks.niveles.campos.filas.columnas.nivel.mostrar_como: use «marca» o «círculo»."
    expect(definitionErrors(() => define({ tipo: "opciones", opciones: options, mostrar_como: "cuadro" }))).toEqual([wrong])
    expect(definitionErrors(() => define({ opciones: options, mostrar_como: true }))).toEqual([wrong])
    expect(definitionErrors(() => define({ tipo: "texto", mostrar_como: "círculo" }))).toEqual(["blocks.niveles.campos.filas.columnas.nivel: clave desconocida «mostrar_como»."])
    expect(definitionErrors(() => defineBlock("niveles", { label: "Niveles", value: { nivel: { type: "string", oneOf, display: "radio" } }, layout: plain }, Object.keys(variables)))).toEqual([
      "blocks.niveles.value.nivel.display: use «marca» o «círculo».",
    ])
  })

  it("writes the data and rules of the blocks shorter than their full form", () => {
    const definition = officialDefinition()
    const lines = (blocks: unknown) => {
      const withoutDesign = Object.values(blocks as Record<string, PhpRecord>).map((block) => Object.fromEntries(Object.entries(block).filter(([key]) => key !== "diseño" && key !== "layout")))
      return JSON.stringify(withoutDesign, null, 2).split("\n").length
    }

    expect(lines(blocksOf(exported(definition)))).toBeLessThan(lines(asJson(fullBlocks(definition))) * 0.64)
  })
})

function legacyUnitsText(payload: unknown): string {
  return JSON.stringify(payload)
    .replace(/"value":\{"unidades":/g, '"value":{"units":')
    .replace(/"campos":\{"unidades":/g, '"campos":{"units":')
    .replace(/"(count|filled|sum)":"unidades/g, '"$1":"units')
    .replace(/"repeat":\{"value":"unidades"\}/g, '"repeat":{"value":"units"}')
    .replace(/\\"value\\":\\"unidades\\"/g, '\\"value\\":\\"units\\"')
}

function legacyUnits(payload: unknown): PhpRecord {
  return JSON.parse(legacyUnitsText(payload)) as PhpRecord
}

describe("template JSON in Spanish", () => {
  it("names the unidades list «unidades» in the export and in every rule and layout path", () => {
    const definition = officialDefinition()
    const text = JSON.stringify(blocksOf(exported(definition)).unidades)

    expect(Object.keys((definition.blocks.unidades as PhpRecord).value as PhpRecord)).toEqual(["unidades"])
    expect(Object.keys(blocksOf(exported(definition)).unidades.campos as PhpRecord)).toEqual(["unidades"])
    expect(text).not.toMatch(/\bunits\b/)
    expect(JSON.stringify(definition.blocks)).not.toMatch(/\bunits\b/)
    expect(text).toContain('"tipo":"repeticion","por":"unidades"')
  })

  it("imports a JSON that still names the unidades list «units», in short and in full form", () => {
    const definition = olderDefinition()
    const short = legacyUnits(htmlExport(definition))
    const full = legacyUnits({ ...htmlExport(definition), tablas: asJson(fullBlocks(definition)) })

    expect(legacyUnitsText(short)).toMatch(/"campos":\{"units":/)
    expect(legacyUnitsText(full)).toMatch(/"value":\{"units":/)
    expect(legacyUnitsText(full)).toMatch(/"filled":"units\.\*\.semanas"/)
    expect(imported(short)).toEqual(definition)
    expect(imported(full)).toEqual(definition)
    const nodes = legacyUnits({ ...htmlExport(definition), tablas: asJson(definition.blocks) })
    expect(legacyUnitsText(nodes)).toMatch(/"repeat":\{"value":"units"\}/)
    expect(imported(nodes)).toEqual(definition)
  })

  it("reads a unidades block value saved under «units» in a field of an older JSON as «unidades»", () => {
    const value = { unidades: [{ nombre: "Matrices", resultado: "Resuelve", semanas: [{ contenidos: "Tema", acd_h: "2" }] }] }
    const node = { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades", props: [], value } }] }
    const old = JSON.parse(JSON.stringify(node).replace('"value":{"unidades":', '"value":{"units":')) as PhpRecord
    const lines = JSON.parse(JSON.stringify(documentLines(node)).replace("&quot;unidades&quot;", "&quot;units&quot;")) as string[]
    const other = { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "practicas", props: [], value: { units: [] } } }] }

    expect(JSON.stringify(lines)).toContain("units")
    expect(fieldDocument(old)).toEqual(node)
    expect(fieldDocument(lines)).toEqual(fieldDocument(documentLines(node)))
    expect(fieldDocument(other)).toEqual(other)
  })

  it("renders a revision snapshot saved with «units» through its own template definition", () => {
    const definition = legacyUnits(asJson(olderDefinition()))
    const value = { units: [{ nombre: "Matrices y determinantes", resultado: "Resuelve sistemas", semanas: [{ contenidos: "Operaciones con matrices", acd_h: "2" }] }] }
    const node = { type: "documentBlock", attrs: { kind: "unidades", props: [], value } }

    expect(JSON.stringify(definition.blocks)).toMatch(/"value":\{"units":/)
    const rendered = JSON.stringify(expandBlock(node, {}, snapshotDefinition({ template_definition: definition })))
    expect(rendered).toContain("Matrices y determinantes")
    expect(rendered).toContain("Operaciones con matrices")
  })

  it("writes the catalog columns with the Spanish names of the book data and reads them back to the Koha names", () => {
    const definition = officialDefinition()
    const payload = exported(definition)
    const english = structuredClone(payload)
    ;(blocksOf(english).bibliografia.catalogo as PhpRecord).columnas = { author: "autor", title: "titulo", year: "anio", place: "ciudad", publisher: "editorial", isbn: "isbn", format: "codigo" }
    const twice = structuredClone(payload)
    ;(blocksOf(twice).bibliografia.catalogo as PhpRecord).columnas = { autor: "autor", author: "titulo" }
    const unknown = structuredClone(payload)
    ;(blocksOf(unknown).bibliografia.catalogo as PhpRecord).columnas = { editor: "autor" }

    expect(blocksOf(payload).bibliografia.catalogo).toEqual({
      lista: "libros",
      columnas: { autor: "autor", titulo: "titulo", anio: "anio", ciudad: "ciudad", editorial: "editorial", isbn: "isbn", codigo: "codigo" },
    })
    expect((imported(payload).blocks.bibliografia as PhpRecord).catalog).toEqual((definition.blocks.bibliografia as PhpRecord).catalog)
    expect(((definition.blocks.bibliografia as PhpRecord).catalog as PhpRecord).map).toEqual({ author: "autor", title: "titulo", year: "anio", place: "ciudad", publisher: "editorial", isbn: "isbn", format: "codigo" })
    expect(imported(english)).toEqual(definition)
    const shelf = structuredClone(payload)
    ;(blocksOf(shelf).bibliografia.catalogo as PhpRecord).columnas = { autor: "autor", signatura: "codigo" }
    expect(((imported(shelf).blocks.bibliografia as PhpRecord).catalog as PhpRecord).map).toEqual({ author: "autor", call_number: "codigo" })
    expect(definitionErrors(() => imported(twice))).toEqual(["blocks.bibliografia.catalogo.columnas: «autor» y «author» son el mismo dato del libro."])
    expect(definitionErrors(() => imported(unknown))).toEqual([
      "blocks.bibliografia.catalogo.columnas: «editor» no es un dato del libro (autor, titulo, anio, ciudad, editorial, isbn, codigo o signatura).",
    ])
  })

  it("writes «horas» for the hour columns and still reads «número»", () => {
    const definition = officialDefinition()
    const payload = exported(definition)
    const weeks = (((blocksOf(payload).unidades.campos as PhpRecord).unidades as PhpRecord).campos as PhpRecord).semanas as PhpRecord
    const columns = weeks.campos as PhpRecord
    const number = JSON.parse(JSON.stringify(payload).replaceAll('"tipo":"horas"', '"tipo":"número"')) as PhpRecord

    for (const key of ["acd_h", "ape_h", "aa_h"]) expect(columns[key]).toMatchObject({ tipo: "horas" })
    expect(JSON.stringify(payload).split('"tipo":"número"')).toHaveLength(2)
    expect(columns.semana).toMatchObject({ tipo: "número" })
    expect(JSON.stringify(number)).toContain('"tipo":"número"')
    expect(imported(number)).toEqual(definition)
    expect(imported(payload)).toEqual(definition)
  })
})

describe("template styles live in document", () => {
  const REDUNDANT = 'style="background:#C3D4EA;font-weight:bold"'

  it("exports the official table headers without repeating the document header background and bold", () => {
    const payload = exported()
    const styles = payload.estilos as Record<string, PhpRecord>
    const text = JSON.stringify(payload)

    expect(styles.encabezado).toEqual({ es_encabezado: true })
    expect(text).toContain('{"texto":"CARRERA:","estilo":"encabezado"}')
    expect(text.match(/"estilo":"encabezado_azul_claro[a-zñ_0-9]*"/g)).toHaveLength(22)
    const faculty = ((((blocksOf(payload).identificacion["diseño"] as PhpRecord[])[0]!.filas as PhpRecord[])[0]!.celdas as PhpRecord[])[0]!.estilo) as string
    expect(styles[faculty]).toEqual({ es_encabezado: true, fondo: "azul", color_texto_celda: "blanco", negrita_celda: true })
  })

  it("imports an older JSON whose headers still repeat the document style and keeps that style", () => {
    const definition = officialDefinition()
    const older = JSON.parse(JSON.stringify(htmlExport(definition)).replaceAll("<th>CARRERA:</th>", `<th ${REDUNDANT.replaceAll('"', '\\"')}>CARRERA:</th>`)) as PhpRecord
    const header = (JSON.stringify(imported(older)).match(/\{"type":"tableHeader","attrs":\{[^}]*\},"content":\[\{"type":"paragraph"[^\]]*"text":"CARRERA:"/) ?? [""])[0]

    expect(JSON.stringify(older)).toContain(REDUNDANT.replaceAll('"', '\\"'))
    expect(header).toContain('"backgroundColor":"#C3D4EA"')
    expect(header).toContain('"bold":true')
    expect(withoutFormat(imported(htmlExport(definition)))).toEqual(withoutFormat(definition))
    expect(imported(exported(definition))).toEqual(definition)
  })
})

describe("the whole template JSON in Spanish", () => {
  const ROOT = ["$schema", "politica_respuestas", "colores", "estilos", "documento", "variables", "tablas", "secciones_obligatorias", "secciones_biblioteca", "campos_docente", "contenidos_predefinidos", "secciones"]

  it("writes every key and enumerated value in Spanish, as in the agreed example", () => {
    const payload = exported()

    expect(Object.keys(payload)).toEqual(ROOT)
    expect(payload).not.toHaveProperty("versión")
    expect(payload).not.toHaveProperty("version")
    expect(payload.politica_respuestas).toBe("protegida")
    expect(payload.documento).toEqual({
      papel: "carta",
      orientacion: "vertical",
      margen_cm: 1.5,
      letra: "Arial",
      interlineado: 1.15,
      espacio_parrafos_pt: 6,
      tamaños: { titulo: 14, seccion: 11, texto: 11 },
      colores: { texto: "negro", titulo: "azul_oscuro_2", fondo_encabezado_tabla: "azul_claro", texto_encabezado_tabla: "negro", borde_tabla: "gris_oscuro", texto_vacio: "gris_oscuro_2" },
      titulo: { texto: "PROGRAMA DE ASIGNATURA (SÍLABO)", negrita: true, cursiva: false, alineacion: "centro" },
      titulo_seccion: { negrita: true, cursiva: false, alineacion: "izquierda" },
      texto: { alineacion: "justificado" },
      encabezado: { logos: [{ fuente: "institucion", alto_pt: 36 }, { fuente: "facultad", alto_pt: 36 }], proporcion_izquierda: 0.638 },
      texto_vacio: "Sin contenido",
      opciones: { margen_cm: [1.5, 2, 2.5, 3], titulo: [10, 14, 16, 18], seccion: [10, 11, 12, 14], texto: [10, 11, 12] },
    })
    const variables = payload.variables as Record<string, PhpRecord>
    expect(variables.nombre_facultad).toEqual({ etiqueta: "Nombre de la facultad", fuente: "identificacion.facultad", ejemplo: "Ciencias Administrativas, Gestión Empresarial e Informática" })
    expect(Object.values(variables).find((variable) => variable.fuente === "identificacion.horas_acd")).toMatchObject({ formato: "numero" })
    expect(Object.values(variables).find((variable) => variable.igual_a === "Unidad profesional")).toMatchObject({ fuente: "identificacion.unidad_organizacion" })
    expect((payload.contenidos_predefinidos as PhpRecord[])[0]).toEqual({ clave: "identificacion", etiqueta: "Identificación institucional", campo: "asignatura" })
    const section = (payload.secciones as PhpRecord[])[0]
    expect(Object.keys(section)).toEqual(["clave", "titulo", "orientacion", "campos"])
    expect(section).toMatchObject({ clave: "identificacion", orientacion: "vertical" })
    const field = (section.campos as PhpRecord[])[0]
    expect(Object.keys(field)).toEqual(["clave", "etiqueta", "quien_llena", "contenido"])
    expect(blocksOf(payload)).toEqual(blocksOf(exported()))
    const outsideBlocks = JSON.stringify({ ...payload, tablas: null, secciones: (payload.secciones as PhpRecord[]).map((item) => ({ ...item, campos: (item.campos as PhpRecord[]).map((one) => ({ ...one, contenido: null })) })) })
    for (const english of ['"document"', '"sections"', '"fields"', '"label"', '"source"', '"sample"', '"paper"', '"letter"', '"portrait"', '"center"', '"left"', '"key"', '"title"', '"content"', '"identification.']) {
      expect(outsideBlocks).not.toContain(english)
    }
  })

  it("writes the field condition in Spanish and accepts an old character limit without using it", async () => {
    const official = officialDefinition()
    const definition = { ...official, field_conditions: { descripcion: { response: "modalidad", options: ["virtual"] } }, field_limits: { descripcion: 900 } } as TemplateDefinition
    const fieldsOf = (payload: PhpRecord) => (payload.secciones as PhpRecord[]).flatMap((section) => section.campos as PhpRecord[])

    const described = fieldsOf(exported(definition)).find((item) => item.clave === "descripcion") as PhpRecord
    expect(described).toMatchObject({ mostrar_si: { respuesta: "modalidad", opciones: ["virtual"] } })
    expect(described).not.toHaveProperty("max_caracteres")
    const payload = exported(official)
    const objective = fieldsOf(payload).find((item) => item.clave === "objetivo_general") as PhpRecord
    objective.max_caracteres = 700
    const fixed = fieldsOf(payload).find((item) => item.quien_llena === "institucional") as PhpRecord
    fixed.max_caracteres = 300
    expect(imported(payload)).not.toHaveProperty("field_limits")
    expect(imported(payload, definition)).not.toHaveProperty("field_limits")
    const errors = await new DraftRequest(prepareDraft(toRuntime(payload) as PhpRecord), official).errors()
    expect(JSON.stringify(errors)).not.toContain("límite de caracteres")
  })

  it("writes «etiqueta_en_documento: false» only on the fields whose name the document leaves out, reads it back and rejects another value", async () => {
    const official = officialDefinition()
    const fieldsOf = (payload: PhpRecord) => (payload.secciones as PhpRecord[]).flatMap((section) => section.campos as PhpRecord[])
    const definition = { ...official, hidden_labels: ["descripcion", "objetivo_general"] } as TemplateDefinition

    const payload = exported(definition)
    const byKey = (key: string) => fieldsOf(payload).find((item) => item.clave === key) as PhpRecord
    expect(byKey("descripcion")).toMatchObject({ etiqueta_en_documento: false })
    expect(Object.keys(byKey("descripcion"))).toEqual(["clave", "etiqueta", "quien_llena", "contenido", "etiqueta_en_documento"])
    expect(byKey("bibliografia")).not.toHaveProperty("etiqueta_en_documento")
    expect(imported(payload, definition).hidden_labels).toEqual(["descripcion", "objetivo_general"])
    expect(imported(payload, definition)).toEqual(definition)

    byKey("descripcion").etiqueta_en_documento = true
    expect(imported(payload, definition).hidden_labels).toEqual(["objetivo_general"])
    byKey("objetivo_general").etiqueta_en_documento = true
    expect(imported(payload, definition)).not.toHaveProperty("hidden_labels")

    const visual = (hidden: string[]) => ({
      version: 1,
      sections: officialSections().map((section) => ({
        key: section.key,
        title: section.title,
        orientation: section.orientation,
        fields: section.fields.map((item) => ({ key: item.key, label: item.label ?? "", quien_llena: item.responsible, content: item.content, ...(hidden.includes(item.key) ? { label_in_document: false } : {}), ...(item.help === undefined ? {} : { help: item.help }) })),
      })),
    })
    expect(new DraftRequest(prepareDraft(toRuntime(visual(["descripcion", "objetivo_general"])) as PhpRecord), definition).definition()).toEqual(definition)
    expect(new DraftRequest(prepareDraft(toRuntime(visual([])) as PhpRecord), definition).definition()).not.toHaveProperty("hidden_labels")

    byKey("descripcion").etiqueta_en_documento = "no"
    const errors = await new DraftRequest(prepareDraft(toRuntime(payload) as PhpRecord), definition).errors()
    const index = (payload.secciones as PhpRecord[]).findIndex((section) => (section.campos as PhpRecord[]).some((item) => item.clave === "descripcion"))
    expect(errors[`secciones.${index}.campos.0.etiqueta_en_documento`]).toEqual(["«Mostrar el nombre en el documento» debe ser verdadero o falso."])
  })

  it("writes «ayuda» only on the fields that have one, reads it back, drops it when empty and rejects more than 200 characters", async () => {
    const official = officialDefinition()
    const fieldsOf = (payload: PhpRecord) => (payload.secciones as PhpRecord[]).flatMap((section) => section.campos as PhpRecord[])
    const definition = { ...official, field_help: { ...(official.field_help as Record<string, string>), objetivo_general: "Escriba un solo objetivo." } } as TemplateDefinition

    const payload = exported(definition)
    const byKey = (key: string) => fieldsOf(payload).find((item) => item.clave === key) as PhpRecord
    expect(Object.keys(byKey("objetivo_general"))).toEqual(["clave", "etiqueta", "quien_llena", "contenido", "ayuda"])
    expect(byKey("objetivo_general").ayuda).toBe("Escriba un solo objetivo.")
    expect(byKey("bibliografia")).not.toHaveProperty("ayuda")
    expect(imported(payload, definition)).toEqual(definition)

    byKey("objetivo_general").ayuda = "   "
    expect(imported(payload, definition).field_help).toEqual(official.field_help)

    const visual = (help: Record<string, string>) => ({
      version: 1,
      sections: officialSections().map((section) => ({
        key: section.key,
        title: section.title,
        orientation: section.orientation,
        fields: section.fields.map((item) => ({ key: item.key, label: item.label ?? "", quien_llena: item.responsible, content: item.content, ...(item.label_in_document === false ? { label_in_document: false } : {}), ...(item.key in help ? { help: help[item.key] } : {}) })),
      })),
    })
    expect(new DraftRequest(prepareDraft(toRuntime(visual(definition.field_help as Record<string, string>)) as PhpRecord), definition).definition()).toEqual(definition)
    expect(new DraftRequest(prepareDraft(toRuntime(visual({})) as PhpRecord), definition).definition()).not.toHaveProperty("field_help")

    byKey("objetivo_general").ayuda = "a".repeat(201)
    const errors = await new DraftRequest(prepareDraft(toRuntime(payload) as PhpRecord), definition).errors()
    const index = (payload.secciones as PhpRecord[]).findIndex((section) => (section.campos as PhpRecord[]).some((item) => item.clave === "objetivo_general"))
    const position = ((payload.secciones as PhpRecord[])[index]!.campos as PhpRecord[]).findIndex((item) => item.clave === "objetivo_general")
    expect(errors[`secciones.${index}.campos.${position}.ayuda`]).toEqual(["El campo ayuda no debe tener más de 200 caracteres."])
  })

  it("exports a field without «ayuda» exactly as before and keeps the definition without help when no field has one", () => {
    const official = officialDefinition()
    const bare = Object.fromEntries(Object.entries(official).filter(([key]) => key !== "field_help"))
    const payload = exported(bare as TemplateDefinition)
    const fields = (payload.secciones as PhpRecord[]).flatMap((section) => section.campos as PhpRecord[])
    expect(fields.some((item) => "ayuda" in item)).toBe(false)
    expect(Object.keys(fields.find((item) => item.clave === "correquisitos_asignatura")!)).toEqual(["clave", "etiqueta", "quien_llena", "contenido"])
    expect(imported(payload, bare as TemplateDefinition)).toEqual(bare)
  })

  it("imports its own export back to the identical definition, with and without an admin-designed table", () => {
    const official = officialDefinition()
    const definition: TemplateDefinition = { ...official, blocks: { ...official.blocks, practicas: practicesBlock(Object.keys(official.variables)) } }

    expect(imported(exported(official))).toEqual(official)
    expect(imported(exported(definition), definition)).toEqual(definition)
  })

  it("accepts Spanish and English keys and values in any mix", () => {
    const definition = officialDefinition()
    const payload = exported(definition)
    const documento = payload.documento as PhpRecord
    const mixed: PhpRecord = {
      ...payload,
      documento: { ...documento, papel: "letter", orientation: "vertical", titulo: { ...(documento.titulo as PhpRecord), alignment: "centro" } },
      sections: (payload.secciones as PhpRecord[]).map((section, index) => (index === 0 ? { key: section.clave, title: section.titulo, orientation: "portrait", fields: section.campos } : section)),
    }
    delete mixed.secciones
    delete mixed["versión"]
    mixed.version = 2

    expect(imported(mixed)).toEqual(definition)
  })
})
