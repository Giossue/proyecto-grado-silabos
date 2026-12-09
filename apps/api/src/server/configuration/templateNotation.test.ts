// @vitest-environment node
import { describe, expect, it } from "vitest"
import { canonicalJson } from "../documents/canonicalJson"
import { defineBlock } from "./blockDefinition"
import { requestInput } from "../http/input"
import { documentLines } from "./documentHtml"
import { officialDefinition, officialSections } from "./officialTemplate"
import { phpShape, record, type PhpRecord } from "./phpValues"
import { DraftRequest, exportedBlock, prepareDraft, toRuntime, validatedSections } from "./templateDraft"
import { decodeElements, encodeElements, notationNames } from "./templateNotation"
import { defineAnyBlock, notationBlock } from "./templateShortForm"
import { helpOf, labelInDocument, type SyllabusTemplate } from "./templatePresentation"
import { templateExport } from "./templateReads"
import { normalizeBlock, normalizeFieldDocument, normalizeTemplateDocument, TemplateValidationError, type TemplateDefinition } from "./templateRuntime"
import { templateInSpanish } from "./templateSpanish"

const request = new Request("https://silabos.ueb.edu.ec/")

function templateWith(definition: TemplateDefinition, contents: Record<string, PhpRecord> = {}): SyllabusTemplate {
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
        fields: [
          { id: `field-${s}-${f}`, blockId: `block-${s}-${f}`, key: field.key, label: field.label ?? field.key, responsible: field.responsible, content: contents[field.key] ?? field.content },
        ],
      })),
    })),
  }
}

function asJson(value: unknown): PhpRecord {
  return JSON.parse(JSON.stringify(phpShape(value))) as PhpRecord
}

function exported(template: SyllabusTemplate = templateWith(officialDefinition())): PhpRecord {
  return asJson(templateExport(request, template, template.definition))
}

function htmlExport(template: SyllabusTemplate): PhpRecord {
  const definition = template.definition
  const variables = Object.keys(definition.variables)
  return asJson(
    templateInSpanish({
      response_policy: "protected",
      document: definition.document,
      variables: definition.variables,
      blocks: Object.fromEntries(Object.entries(definition.blocks).map(([kind, block]) => [kind, exportedBlock(kind, record(block), variables)])),
      required_sections: definition.required_sections,
      library_sections: definition.library_sections,
      teacher_fields: definition.teacher_fields ?? [],
      presets: (definition.presets as PhpRecord[]).map((preset) => ({ key: preset.key, label: preset.label, field: preset.field })),
      sections: template.sections.map((section) => ({
        key: section.key,
        title: section.title,
        orientation: section.orientation,
        fields: section.blocks.flatMap((block) =>
          block.fields.map((field) => ({ key: field.key, label: field.label, quien_llena: field.responsible, content: documentLines(field.content), ...labelInDocument(definition, field.key), ...helpOf(definition, field.key) })),
        ),
      })),
    }),
  )
}

function draftOf(payload: PhpRecord, current: TemplateDefinition = officialDefinition()): DraftRequest {
  return new DraftRequest(prepareDraft(toRuntime(payload) as PhpRecord), current)
}

async function uploaded(payload: PhpRecord): Promise<PhpRecord> {
  const body = new Request("http://localhost/api/v1/admin/template/x/json", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
  return toRuntime(await requestInput(body)) as PhpRecord
}

async function importedParts(payload: PhpRecord): Promise<string> {
  const draft = new DraftRequest(prepareDraft(await uploaded(payload)), officialDefinition())
  expect(await draft.errors()).toEqual({})
  const definition = draft.definition()
  const sections = validatedSections(draft.input).map((section) => ({
    ...section,
    fields: section.fields.map((field) => ({ ...field, content: normalizeFieldDocument(field.content, definition) })),
  }))
  return canonicalJson({ definition, sections })
}

function withoutFontSizes(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutFontSizes)
  if (value === null || typeof value !== "object") return value
  const out: PhpRecord = Object.fromEntries(Object.entries(value).filter(([key]) => key !== "fontSize" && key !== "textOrientation").map(([key, item]) => [key, withoutFontSizes(item)]))
  if (Array.isArray(out.marks)) {
    const marks = (out.marks as PhpRecord[]).filter((mark) => mark.type !== "textStyle" || Object.keys(record(mark.attrs)).length > 0)
    if (marks.length > 0) out.marks = marks
    else delete out.marks
  }
  return out
}

function sameAsHtml(spanish: string, html: string): void {
  expect(spanish).toContain('"fontSize":')
  expect(spanish).toContain('"textOrientation":"vertical"')
  expect(canonicalJson(withoutFontSizes(JSON.parse(spanish)))).toBe(html)
}

async function errorsOf(payload: PhpRecord): Promise<string> {
  return Object.entries(await draftOf(payload).errors())
    .flatMap(([path, messages]) => messages.map((message) => `${path}: ${message}`))
    .join("\n")
}

function keysWithin(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysWithin(item, into))
  else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      into.add(key)
      if ((key === "campos" || key === "propiedades") && !Array.isArray(item)) Object.values(record(item)).forEach((data) => keysWithin(data, into))
      else keysWithin(item, into)
    }
  }
  return into
}

const ENGLISH_KEYS = [
  "type", "content", "attrs", "marks", "label", "value", "props", "rules", "layout", "catalog", "code", "on", "message", "checks", "hint",
  "count", "filled", "sum", "equals", "max", "min", "errorMessage", "title", "keep_if", "oneOf", "const", "items", "properties",
  "minItems", "maxItems", "initial", "multiline", "maxLength", "colspan", "rowspan", "repeat", "when", "band", "kind", "options",
]

function textsWithin(value: unknown): string[] {
  if (typeof value === "string") return [value]
  if (Array.isArray(value)) return value.flatMap(textsWithin)
  return value !== null && typeof value === "object" ? Object.values(value).flatMap(textsWithin) : []
}

function contentOf(payload: PhpRecord, key: string): PhpRecord[] {
  const fields = (payload.secciones as PhpRecord[]).flatMap((section) => section.campos as PhpRecord[])
  return fields.find((field) => field.clave === key)!.contenido as PhpRecord[]
}

const everyElement: PhpRecord = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      attrs: { textAlign: "center" },
      content: [
        { type: "text", text: "Todo ", marks: [{ type: "bold" }, { type: "italic" }, { type: "underline" }] },
        { type: "text", text: "color", marks: [{ type: "textStyle", attrs: { color: "#C00000", fontFamily: "Arial" } }] },
        { type: "hardBreak" },
        { type: "variable", attrs: { id: "nombre_carrera", listStyle: "number" } },
        { type: "response", attrs: { kind: "texto", options: [], value: "", required: false, help: "Solo texto", maxLength: 300, id: "r_texto" } },
        {
          type: "response",
          attrs: {
            kind: "varias",
            options: [{ const: "o1", title: "Aula" }, { const: "o2", title: "Laboratorio" }],
            value: [],
            minChoices: 1,
            maxChoices: 2,
            id: "r_varias",
            showIf: { response: "r_texto", options: ["o1"] },
          },
        },
        {
          type: "response",
          attrs: { kind: "una", options: [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }], value: "o2", display: "desplegable", id: "r_una" },
        },
      ],
    },
    { type: "paragraph" },
    { type: "paragraph", content: [{ type: "variable", attrs: { id: "nombre_carrera" } }] },
    {
      type: "bulletList",
      content: [
        { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Uno" }] }] },
        {
          type: "listItem",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Dos" }] },
            { type: "orderedList", content: [{ type: "listItem", content: [{ type: "paragraph", attrs: { textAlign: "justify" }, content: [{ type: "text", text: "Dos a" }] }] }] },
          ],
        },
        { type: "listItem", content: [{ type: "paragraph" }] },
      ],
    },
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [
            {
              type: "tableHeader",
              attrs: { colspan: 2, rowspan: 1, colwidth: [120, 240], backgroundColor: "#4F81BD", textColor: "#FFFFFF", textAlign: "right", bold: true, italic: true, borderStyle: "thick" },
              content: [{ type: "paragraph", content: [{ type: "text", text: "Encabezado" }] }],
            },
          ],
        },
        {
          type: "tableRow",
          content: [
            { type: "tableCell", attrs: { bold: false, italic: false, textAlign: "left", borderStyle: "none" }, content: [{ type: "paragraph" }] },
            {
              type: "tableCell",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Varios" }] },
                { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "bloques" }] }] }] },
              ],
            },
          ],
        },
        {
          type: "tableRow",
          content: [
            { type: "tableHeader", attrs: { borderStyle: "thin" }, content: [{ type: "paragraph", attrs: { textAlign: "center" } }] },
            { type: "tableCell", content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph" }] }] }] }] },
          ],
        },
      ],
    },
    { type: "documentBlock", attrs: { kind: "unidades", props: [], value: [] } },
  ],
}

const everyData: PhpRecord = {
  label: "Todos los datos",
  props: { encabezado: { type: "string", title: "Encabezado", maxLength: 80, multiline: false } },
  value: {
    corto: { type: "string", title: "Corto", errorMessage: "Muy largo.", maxLength: 40, minLength: 1, multiline: false },
    largo: { type: "string", multiline: true, help: "Tema(s):\nSubtemas" },
    normal: { type: "string" },
    horas: { type: "number", help: "Horas de la semana" },
    cantidad: { type: "number", title: "Cantidad", maximum: 20, multipleOf: 1 },
    responde: { type: "string", oneOf: [{ const: "si", title: "Sí" }, { const: "no", title: "No" }] },
    nivel: { type: "string", title: "Nivel", oneOf: [{ const: "alto", title: "Alto" }, { const: "bajo", title: "Bajo" }], keep_if: { value: "responde", equals: "si" } },
    detalle: { type: "string", keep_if: { value: "normal", empty: false } },
    grupo: { type: "object", title: "Grupo", properties: { dentro: { type: "number", keep_if: { variable: "semanas_periodo", zero: false } } } },
    filas: {
      type: "array",
      title: "fila",
      errorMessage: "De 1 a 5 filas.",
      minItems: 1,
      maxItems: 5,
      initial: 2,
      items: { type: "object", properties: { libro: { type: "string" }, partes: { type: "array", minItems: 0, maxItems: 3, items: { type: "object", properties: { parte: { type: "string" } } } } } },
    },
    notas: { type: "array", minItems: 0, maxItems: 4, items: { type: "string", multiline: true } },
    grupos: { type: "array", minItems: 2, maxItems: 2, items: { type: "object", title: "Grupo", properties: { x: { type: "string" } } } },
  },
  rules: [
    { code: "una_regla", on: "submit", message: "Complete las filas.", hint: "Cada fila necesita su libro", checks: [{ label: "Libros", filled: "filas.*.libro", equals: { count: "filas" } }] },
    { code: "otra_regla", on: "save", message: "Pasa el límite.", checks: [{ count: "filas", max: 5 }, { sum: "cantidad", min: 0 }, { count: "notas", max: { variable: "semanas_periodo" } }] },
  ],
  catalog: { list: "filas", map: { title: "libro" } },
  layout: [
    {
      type: "group",
      attrs: { repeat: { value: "filas", as: "fila", at_least: 2, note: "(Una tabla por fila)" }, when: { variable: "semanas_periodo", zero: false } },
      content: [
        {
          type: "table",
          attrs: { when: { prop: "encabezado", empty: false } },
          content: [
            {
              type: "tableRow",
              attrs: { band: "#E1E9F4" },
              content: [
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "slot", attrs: { index: true } }, { type: "slot", attrs: { counter: "numero" } }] }] },
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "slot", attrs: { item: "fila.libro" }, marks: [{ type: "bold" }, { type: "textStyle", attrs: { color: "#FFFFFF", fontSize: 7.5 } }] }] }] },
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "slot", attrs: { value: "libro" } }] }] },
              ],
            },
          ],
        },
      ],
    },
    {
      type: "group",
      content: [
        { type: "paragraph", content: [{ type: "slot", attrs: { prop: "encabezado" } }] },
        { type: "paragraph", content: [{ type: "slot", attrs: { value: "responde", option: "si", mark: "X" } }] },
        { type: "paragraph", attrs: { when: { value: "responde", equals: "si" } }, content: [{ type: "slot", attrs: { sum: "cantidad" } }, { type: "slot", attrs: { count: "filas.*.partes" } }] },
      ],
    },
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          attrs: { repeat: { value: "notas" } },
          content: [{ type: "tableCell", attrs: { when: { value: "normal", empty: false } }, content: [{ type: "paragraph", content: [{ type: "variable", attrs: { id: "nombre_carrera" } }] }] }],
        },
      ],
    },
  ],
}

describe("JSON de la plantilla en español", () => {
  it("no escribe HTML ni claves en inglés", () => {
    const json = exported()
    const keys = keysWithin(json)
    expect(ENGLISH_KEYS.filter((key) => keys.has(key))).toEqual([])
    expect(textsWithin(json).filter((text) => /<\/?[a-z]+[\s>]|data-[a-z]+=/i.test(text))).toEqual([])
    expect([...keys].filter((key) => key.startsWith("data-"))).toEqual([])
  })

  it("define los colores y estilos una sola vez y los usa por nombre", () => {
    const json = exported()
    const colors = json.colores as Record<string, string>
    const styles = json.estilos as Record<string, PhpRecord>
    expect(colors).toMatchObject({ azul_claro: "#C3D4EA", azul_muy_claro: "#E1E9F4", negro: "#000000", blanco: "#FFFFFF" })
    expect(new Set(Object.values(colors)).size).toBe(Object.values(colors).length)
    expect(styles.encabezado).toMatchObject({ es_encabezado: true })
    const body = JSON.stringify({ ...json, colores: null })
    expect(body).not.toMatch(/#[0-9a-fA-F]{6}/)
    expect(JSON.stringify(json.tablas)).toContain('"estilo":"encabezado_azul_claro"')
    expect(Object.keys(json).slice(0, 4)).toEqual(["$schema", "politica_respuestas", "colores", "estilos"])
  })

  it("usa los nombres de la muestra en los datos y el diseño de las tablas", () => {
    const units = (exported().tablas as Record<string, PhpRecord>).unidades!
    expect((units.campos as PhpRecord).unidades).toMatchObject({ tipo: "lista", minimo: 1, maximo: 8, inicial: 4, mensaje_error: "La planificación admite de 1 a 8 unidades." })
    const [repetition] = units.diseño as PhpRecord[]
    expect(repetition).toMatchObject({ tipo: "repeticion", por: "unidades" })
    const [table] = repetition!.contenido as PhpRecord[]
    expect(table!.tipo).toBe("tabla")
    const rows = table!.filas as PhpRecord[]
    expect((rows[0]!.celdas as PhpRecord[])[0]).toMatchObject({ texto: "Unidad No.", filas_combinadas: 2 })
    expect((rows[0]!.celdas as PhpRecord[])[1]).toMatchObject({ numeracion: true })
    expect(rows.find((row) => row.repetir_por === "semanas")).toMatchObject({ color_alterno: "azul_muy_claro" })
    expect(JSON.stringify(rows)).toContain('"suma":"semanas.*.acd_h"')
  })

  it("da con el estilo el formato del texto de la celda, y deja vacía la celda sin texto", () => {
    const json = exported()
    const styles = json.estilos as Record<string, PhpRecord>
    const rows = ((((json.tablas as Record<string, PhpRecord>).unidades!.diseño as PhpRecord[])[0]!.contenido as PhpRecord[])[0]!.filas as PhpRecord[])
    const first = (rows[0]!.celdas as PhpRecord[])[0]!
    expect(first).toEqual({ texto: "Unidad No.", estilo: "encabezado_azul_claro_letra_azul_oscuro_negrita_tamaño_12", filas_combinadas: 2 })
    expect(styles.encabezado_azul_claro_letra_azul_oscuro_negrita_tamaño_12).toEqual({ es_encabezado: true, fondo: "azul_claro", color_texto: "azul_oscuro", negrita: true, tamaño_texto: 12, alineacion: "centro" })
    expect(styles.encabezado_azul_claro_derecha).toMatchObject({ alineacion: "derecha" })
    expect(styles.encabezado_azul_claro).toEqual({ es_encabezado: true, fondo: "azul_claro", color_texto: expect.any(String), negrita: true, tamaño_texto: 8, alineacion: "centro" })
    const total = rows.at(-1)!.celdas as PhpRecord[]
    expect(total.at(-1)).toEqual({ estilo: "encabezado_azul_claro", columnas_combinadas: 4 })
  })

  it("importa la plantilla oficial igual que desde el HTML, salvo el tamaño de letra y el texto vertical, que el HTML no escribe", async () => {
    const template = templateWith(officialDefinition())
    sameAsHtml(await importedParts(exported(template)), await importedParts(htmlExport(template)))
  })

  it("al subir el archivo conserva los espacios del texto y los datos vacíos de una tabla llenada", async () => {
    const definition = officialDefinition()
    const units = record(definition.blocks.unidades)
    const filled = structuredClone(record(normalizeBlock("unidades", units, { kind: "unidades", props: [], value: [] }).value))
    ;(filled.unidades as PhpRecord[])[0]!.nombre = "Álgebra"
    const content = normalizeFieldDocument(
      {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Carrera de " }, { type: "variable", attrs: { id: "nombre_carrera" } }, { type: "text", text: " ", marks: [{ type: "bold" }] }] },
          { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "  Con sangría" }] }] }, { type: "tableCell", content: [{ type: "paragraph" }] }] }] },
          { type: "documentBlock", attrs: { kind: "unidades", props: [], value: filled } },
        ],
      },
      definition,
    )
    const key = officialSections()[0]!.fields[0]!.key
    const template = templateWith(definition, { [key]: content })
    const draft = new DraftRequest(prepareDraft(await uploaded(exported(template))), definition)

    expect(await draft.errors()).toEqual({})
    const field = validatedSections(draft.input).flatMap((section) => section.fields).find((item) => item.key === key)!
    expect(canonicalJson(normalizeFieldDocument(field.content, draft.definition()))).toBe(canonicalJson(content))
  })

  it("no pierde ningún elemento del contenido de un campo", () => {
    const definition = officialDefinition()
    const document = normalizeFieldDocument(everyElement, definition)
    const names = notationNames([document])
    const written = asJson({ contenido: encodeElements(document.content as unknown[], names) }).contenido as unknown[]
    const resolved = asJson({ colores: names.colors, estilos: names.styles, secciones: [{ campos: [{ contenido: written }] }] })
    const prepared = prepareDraft(toRuntime(resolved) as PhpRecord)
    const content = ((prepared.sections as PhpRecord[])[0]!.fields as PhpRecord[])[0]!.content
    const back = normalizeFieldDocument({ type: "doc", content: decodeElements(content, "contenido") }, definition)
    expect(canonicalJson(back)).toBe(canonicalJson(document))
    expect(textsWithin(written).filter((text) => /<\/?[a-z]+[\s>]/i.test(text))).toEqual([])
  })

  it("escribe y lee «con_formato» de un «Texto libre»", () => {
    const definition = officialDefinition()
    const space = (format: boolean): PhpRecord => ({ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", format } }] })
    const document = normalizeFieldDocument({ type: "doc", content: [space(true), space(false)] }, definition)
    const written = asJson({ contenido: encodeElements(document.content as unknown[], notationNames([document])) }).contenido as PhpRecord[]
    expect(written.map((element) => (element.contenido as PhpRecord[])[0])).toEqual([{ respuesta: "texto", con_formato: true }, { respuesta: "texto", con_formato: false }])
    const back = normalizeFieldDocument({ type: "doc", content: decodeElements(written, "contenido") }, definition)
    expect(canonicalJson(back)).toBe(canonicalJson(document))
  })

  it("no pierde ningún tipo de dato, regla ni elemento del diseño de una tabla", () => {
    const variables = Object.keys(officialDefinition().variables)
    const table = defineAnyBlock("todo", toRuntime(everyData), variables)
    const names = notationNames([{ type: "doc", content: table.layout }])
    const written = asJson(notationBlock(table, names))
    const keys = keysWithin(written)
    expect(ENGLISH_KEYS.filter((key) => keys.has(key))).toEqual([])
    const payload = asJson({ colores: names.colors, estilos: names.styles, tablas: { todo: written } })
    const prepared = prepareDraft(toRuntime(payload) as PhpRecord)
    const back = defineAnyBlock("todo", (prepared.blocks as PhpRecord).todo, variables)
    expect(canonicalJson(back)).toBe(canonicalJson(table))
    expect(normalizeBlock("todo", back, { kind: "todo", props: [], value: [] })).toEqual(normalizeBlock("todo", table, { kind: "todo", props: [], value: [] }))
  })

  it("exporta e importa un campo con respuestas, listas y una tabla ya llenada", async () => {
    const definition = officialDefinition()
    const units = record(definition.blocks.unidades)
    const filled = structuredClone(record(normalizeBlock("unidades", units, { kind: "unidades", props: [], value: [] }).value))
    ;(filled.unidades as PhpRecord[])[0]!.nombre = "Álgebra"
    const content = normalizeTemplateDocument(
      { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades", props: [], value: filled } }] },
      Object.keys(definition.variables),
      definition,
    )
    const key = officialSections()[0]!.fields[0]!.key
    const json = exported(templateWith(definition, { [key]: content }))
    expect(contentOf(json, key)).toEqual([expect.objectContaining({ tipo: "tabla_definida", tabla: "unidades" })])
    expect(JSON.stringify(contentOf(json, key))).toContain("Álgebra")
    sameAsHtml(await importedParts(json), await importedParts(htmlExport(templateWith(definition, { [key]: content }))))
  })

  it("acepta colores y estilos con nombres propios puestos a mano", async () => {
    const json = exported()
    const key = officialSections()[0]!.fields[0]!.key
    ;(json.colores as PhpRecord).mi_verde = "#00FF00"
    ;(json.estilos as PhpRecord).mio = { fondo: "mi_verde", negrita: true }
    const contenido = contentOf(json, key)
    contenido.splice(0, contenido.length, { tipo: "tabla", filas: [{ celdas: [{ texto: "Hola", estilo: "mio", alineacion: "centro" }] }] })
    expect(await errorsOf(json)).toBe("")
    const field = validatedSections(draftOf(json).input).flatMap((section) => section.fields).find((item) => item.key === key)!
    expect(JSON.stringify(field.content)).toContain('"backgroundColor":"#00FF00"')
    expect(JSON.stringify(field.content)).toContain('"textAlign":"center"')
  })

  it("rechaza en español un color, un estilo, un elemento o una clave que no existen", async () => {
    const key = officialSections()[0]!.fields[0]!.key
    const withContent = (element: PhpRecord): PhpRecord => {
      const json = exported()
      const contenido = contentOf(json, key)
      contenido.splice(0, contenido.length, element)
      return json
    }
    const cell = (extra: PhpRecord) => ({ tipo: "tabla", filas: [{ celdas: [{ texto: "a", ...extra }] }] })
    expect(await errorsOf(withContent(cell({ fondo: "morado_raro" })))).toContain("contenido.0.filas.0.celdas.0.fondo: el color «morado_raro» no está en «colores».")
    expect(await errorsOf(withContent(cell({ estilo: "no_hay" })))).toContain("contenido.0.filas.0.celdas.0.estilo: el estilo «no_hay» no está en «estilos».")
    expect(await errorsOf(withContent({ tipo: "dibujo" }))).toContain("contenido.0.tipo: «dibujo» no es un elemento.")
    expect(await errorsOf(withContent(cell({ colspan: 2 })))).toContain("contenido.0.filas.0.celdas.0: clave desconocida «colspan».")
    const broken = exported()
    ;(broken.colores as PhpRecord).azul_claro = "celeste"
    expect(await errorsOf(broken)).toContain("colores.azul_claro: escriba un color como #RRGGBB.")
    const style = exported()
    ;(style.estilos as Record<string, PhpRecord>).encabezado!.sombra = true
    expect(await errorsOf(style)).toContain("estilos.encabezado: clave desconocida «sombra».")
  })

  const firstKey = () => officialSections()[0]!.fields[0]!.key
  const withFirstContent = (content: unknown[]): PhpRecord => {
    const json = exported()
    const contenido = contentOf(json, firstKey()) as unknown[]
    contenido.splice(0, contenido.length, ...content)
    return json
  }

  it("responde con un error en español, sin fallar, cuando el contenido no trae «tipo»", async () => {
    for (const content of [[{ texto: "Hola" }], [{ Tipo: "parrafo", texto: "Hola" }], [[{ tipo: "parrafo" }]], ["<p></p>", { texto: "Hola" }]]) {
      expect(await errorsOf(withFirstContent(content))).toContain("contenido.0")
    }
  })

  it("rechaza en el contenido de una sección lo que solo vale en el diseño de una tabla", async () => {
    const paragraph = (extra: PhpRecord) => ({ tipo: "parrafo", texto: "Hola", ...extra })
    const row = (extra: PhpRecord, cell: PhpRecord = {}) => ({ tipo: "tabla", filas: [{ ...extra, celdas: [{ texto: "a", ...cell }] }] })
    const cases: [unknown, string][] = [
      [paragraph({ visible_si: { variable: "semanas_periodo", es_cero: true } }), "contenido.0.visible_si"],
      [paragraph({ repetir_por: "zzz" }), "contenido.0.repetir_por"],
      [row({ color_alterno: "azul_claro" }), "contenido.0.filas.0.color_alterno"],
      [row({}, { alias: "x" }), "contenido.0.filas.0.celdas.0.alias"],
      [{ tipo: "lista_viñetas", elementos: [{ texto: "a", repeticiones_minimas: 2 }] }, "contenido.0.elementos.0.repeticiones_minimas"],
      [{ tipo: "parrafo", contenido: [{ texto: "a", visible_si: { campo: "x", es_cero: true } }] }, "contenido.0.contenido.0.visible_si"],
      [row({}, { contenido: [{ tipo: "parrafo", texto: "a", repetir_por: "x" }] }), "contenido.0.filas.0.celdas.0.contenido.0.repetir_por"],
      [{ tipo: "grupo", contenido: [paragraph({})] }, "contenido.0.tipo"],
      [{ tipo: "parrafo", campo: "nombre" }, "contenido.0.campo"],
      [row({}, { tamaño_texto: 8 }), "contenido.0.filas.0.celdas.0.tamaño_texto"],
      [{ tipo: "parrafo", contenido: [{ texto: "a", tamaño_texto: 8 }] }, "contenido.0.contenido.0.tamaño_texto"],
      [row({}, { orientacion_texto: "vertical" }), "contenido.0.filas.0.celdas.0.orientacion_texto"],
    ]
    for (const [element, path] of cases) expect(await errorsOf(withFirstContent([element]))).toContain(`${path}: solo se usa en el diseño de una tabla.`)
  })

  it("no confunde con esas opciones los datos de una tabla insertada ni las opciones de una respuesta", async () => {
    const json = withFirstContent([{ tipo: "parrafo", respuesta: "una", id: "r_si", opciones: { alias: "Alias", campo: "Campo" } }, { tipo: "tabla_definida", tabla: "unidades" }])
    expect(await errorsOf(json)).toBe("")
  })

  it("deja que «false» en una parte del texto anule el formato de la celda", async () => {
    const json = withFirstContent([
      { tipo: "tabla", filas: [{ celdas: [{ negrita: true, cursiva: true, subrayado: true, contenido: [{ texto: "a" }, { texto: "b", negrita: false, cursiva: false, subrayado: false }] }] }] },
    ])
    expect(await errorsOf(json)).toBe("")
    const field = validatedSections(draftOf(json).input).flatMap((section) => section.fields).find((item) => item.key === firstKey())!
    const text = JSON.stringify(normalizeFieldDocument(field.content, officialDefinition()))
    expect(text).toContain('{"type":"text","text":"a","marks":[{"type":"bold"},{"type":"italic"},{"type":"underline"}]}')
    expect(text).toContain('{"type":"text","text":"b"}')
  })

  it("deja que «false» en una celda de una tabla interior anule el formato de la celda exterior", async () => {
    const inner = { tipo: "tabla", filas: [{ celdas: [{ texto: "a", negrita: false, cursiva: false, subrayado: false }, { contenido: [{ texto: "b" }, { texto: "c" }], negrita: false }, { texto: "d" }] }] }
    const json = withFirstContent([{ tipo: "tabla", filas: [{ celdas: [{ negrita: true, cursiva: true, subrayado: true, contenido: [inner] }] }] }])
    expect(await errorsOf(json)).toBe("")
    const field = validatedSections(draftOf(json).input).flatMap((section) => section.fields).find((item) => item.key === firstKey())!
    const text = JSON.stringify(normalizeFieldDocument(field.content, officialDefinition()))
    expect(text).toContain('{"type":"text","text":"a"}')
    expect(text).toContain('{"type":"text","text":"b","marks":[{"type":"italic"},{"type":"underline"}]}')
    expect(text).toContain('{"type":"text","text":"c","marks":[{"type":"italic"},{"type":"underline"}]}')
    expect(text).toContain('{"type":"text","text":"d","marks":[{"type":"bold"},{"type":"italic"},{"type":"underline"}]}')
  })

  it("no recorta el texto del diseño aunque el archivo mezcle nombres en inglés y en español", async () => {
    const design = [{ tipo: "parrafo", contenido: [{ texto: "Dato: " }, { campo: "dato" }] }]
    const block = { titulo: "Nueva", campos: { dato: { tipo: "texto" } }, diseño: design }
    for (const payload of [{ blocks: { nueva: block } }, { tablas: { nueva: block } }]) {
      expect(JSON.stringify(await uploaded(payload))).toContain('"texto":"Dato: "')
    }
    for (const [sections, fields, content] of [["secciones", "fields", "contenido"], ["sections", "campos", "contenido"], ["secciones", "campos", "content"]]) {
      const payload = { [sections!]: [{ [fields!]: [{ [content!]: [{ tipo: "parrafo", texto: "Dato: " }] }] }] }
      expect(JSON.stringify(await uploaded(payload))).toContain('"texto":"Dato: "')
    }
  })

  it("dice la ruta en español cuando falla el diseño o los datos de una tabla", () => {
    const variables = Object.keys(officialDefinition().variables)
    const message = (block: PhpRecord): string => {
      try {
        defineAnyBlock("nueva", toRuntime(block), variables)
      } catch (error) {
        if (error instanceof TemplateValidationError) return Object.values(error.errors).flat().join("\n")
        throw error
      }
      return ""
    }
    const base = (extra: PhpRecord): PhpRecord => ({ titulo: "Nueva", campos: { dato: { tipo: "texto" } }, diseño: [{ tipo: "parrafo", campo: "dato" }], ...extra })
    expect(message(base({}))).toBe("")
    expect(message(base({ diseño: [{ tipo: "parrafo", campo: "otro" }] }))).toContain("blocks.nueva.diseño: «otro» no es un dato del valor del bloque.")
    expect(message(base({ campos: { dato: { tipo: "texto", max_caracteres: 0 } } }))).toContain("blocks.nueva.campos.dato.max_caracteres")
    expect(message(base({ campos: { dato: { tipo: "lista", minimo: 1, maximo: 500, campos: { a: { tipo: "texto" } } } } }))).toContain("blocks.nueva.campos.dato.maximo")
    expect(message(base({ campos: { dato: { tipo: "texto", visible_si: { campo: "dato" } } } }))).toContain("blocks.nueva.campos.dato.visible_si")
    expect(message(base({ reglas: [{ codigo: "x", al: "nunca", mensaje: "m", comprobaciones: [{ contar: "dato", maximo: 1 }] }] }))).toContain("blocks.nueva.reglas.0.al: use «guardar» o «enviar».")
  })

  it("sigue importando una tabla escrita con el diseño en HTML", () => {
    const definition = officialDefinition()
    const variables = Object.keys(definition.variables)
    for (const [kind, block] of Object.entries(definition.blocks)) {
      const old = asJson(exportedBlock(kind, record(block), variables))
      expect(canonicalJson(defineAnyBlock(kind, toRuntime(old), variables))).toBe(canonicalJson(defineBlock(kind, toRuntime(asJson({ ...record(block), layout: documentLines({ type: "doc", content: record(block).layout }) })), variables)))
    }
  })

  it("lee y escribe el tamaño de letra, la nota de la plantilla y la ayuda de un dato, y rechaza en español lo que no vale", () => {
    const variables = Object.keys(officialDefinition().variables)
    const message = (block: PhpRecord): string => {
      try {
        defineAnyBlock("nueva", toRuntime(block), variables)
      } catch (error) {
        if (error instanceof TemplateValidationError) return Object.values(error.errors).flat().join("\n")
        throw error
      }
      return ""
    }
    const block: PhpRecord = {
      titulo: "Nueva",
      campos: { filas: { tipo: "lista", minimo: 1, maximo: 4, campos: { tema: { tipo: "texto largo", ayuda: "Tema(s):\nSubtemas" }, horas: { tipo: "horas", ayuda: "0" } } } },
      diseño: [
        {
          tipo: "repeticion",
          por: "filas",
          nota_en_plantilla: "(Se implementarán tantos cuadros como filas)",
          contenido: [{ tipo: "tabla", filas: [{ celdas: [{ texto: "Tema", tamaño_texto: 7.5, color_texto: "#365F91", es_encabezado: true }, { contenido: [{ texto: "Horas ", tamaño_texto: 8 }, { campo: "horas" }] }] }, { celdas: [{ campo: "tema" }, { campo: "horas" }] }] }],
        },
      ],
    }
    const table = defineAnyBlock("nueva", toRuntime(block), variables)
    const layout = JSON.stringify(table.layout)
    expect(layout).toContain('"repeat":{"value":"filas","note":"(Se implementarán tantos cuadros como filas)"}')
    expect(layout).toContain('{"type":"textStyle","attrs":{"color":"#365F91","fontSize":7.5}}')
    expect(layout).toContain('"marks":[{"type":"textStyle","attrs":{"fontSize":8}}]')
    const items = record(record(record(table.value).filas).items)
    expect(record(record(items.properties).tema).help).toBe("Tema(s):\nSubtemas")
    expect(record(record(items.properties).horas).help).toBe("0")
    const names = notationNames([{ type: "doc", content: table.layout }])
    const written = asJson(notationBlock(table, names))
    expect(JSON.stringify(written)).toContain('"nota_en_plantilla":"(Se implementarán tantos cuadros como filas)"')
    expect(Object.values(names.styles)).toContainEqual({ es_encabezado: true, color_texto: "azul_oscuro", "tamaño_texto": 7.5 })
    expect(JSON.stringify(written)).toContain('{"texto":"Horas ","tamaño_texto":8}')
    expect(JSON.stringify(written)).toContain('"ayuda":"Tema(s):\\nSubtemas"')
    const prepared = prepareDraft(toRuntime(asJson({ colores: names.colors, estilos: names.styles, tablas: { nueva: written } })) as PhpRecord)
    expect(canonicalJson(defineAnyBlock("nueva", (prepared.blocks as PhpRecord).nueva, variables))).toBe(canonicalJson(table))

    const short = defineAnyBlock("corta", toRuntime({ titulo: "Corta", campos: { tema: { tipo: "texto largo", ayuda: "Escriba el tema" } }, diseño: [{ tipo: "parrafo", campo: "tema" }] }), variables)
    expect(record(record(short.value).tema).help).toBe("Escriba el tema")

    const celda = (extra: PhpRecord): PhpRecord => ({ titulo: "Nueva", campos: { dato: { tipo: "texto" } }, diseño: [{ tipo: "tabla", filas: [{ celdas: [{ campo: "dato", ...extra }] }] }] })
    expect(message(celda({ tamaño_texto: 5 }))).toContain("blocks.nueva.diseño.0.filas.0.celdas.0.tamaño_texto: el tamaño de letra va de 6 a 72 puntos, en pasos de 0.5.")
    expect(message(celda({ tamaño_texto: "grande" }))).toContain("tamaño_texto: el tamaño de letra va de 6 a 72 puntos, en pasos de 0.5.")
    expect(message({ titulo: "Nueva", campos: { dato: { tipo: "texto", ayuda: 3 } }, diseño: [{ tipo: "parrafo", campo: "dato" }] })).toContain("blocks.nueva.campos.dato.ayuda: escriba un texto de hasta 200 caracteres.")
    expect(message({ titulo: "Nueva", campos: { dato: { tipo: "opciones", opciones: { a: "A" }, ayuda: "Elija" } }, diseño: [{ tipo: "parrafo", campo: "dato" }] })).toContain("blocks.nueva.campos.dato: clave desconocida «ayuda».")
    expect(message({ titulo: "Nueva", campos: { dato: { tipo: "texto" } }, diseño: [{ tipo: "grupo", nota_en_plantilla: "Nota", contenido: [{ tipo: "parrafo", campo: "dato" }] }] })).toContain("blocks.nueva.diseño.0: clave desconocida «nota_en_plantilla».")
    expect(message({ titulo: "Nueva", campos: { filas: { tipo: "lista", minimo: 1, maximo: 3, campos: { a: { tipo: "texto" } } } }, diseño: [{ tipo: "repeticion", por: "filas", nota_en_plantilla: "", contenido: [{ tipo: "parrafo", campo: "a" }] }] })).toContain("blocks.nueva.diseño.0.nota_en_plantilla: escriba un texto de hasta 300 caracteres.")
  })

  it("lee y escribe la orientación vertical del texto de una celda del diseño y rechaza otra", () => {
    const variables = Object.keys(officialDefinition().variables)
    const block = (extra: PhpRecord): PhpRecord => ({ titulo: "Nueva", campos: { dato: { tipo: "texto" } }, diseño: [{ tipo: "tabla", filas: [{ celdas: [{ texto: "Semanas", es_encabezado: true, ...extra }, { campo: "dato" }] }] }] })
    const table = defineAnyBlock("nueva", toRuntime(block({ orientacion_texto: "vertical" })), variables)
    expect(JSON.stringify(table.layout)).toContain('"textOrientation":"vertical"')
    expect(JSON.stringify(defineAnyBlock("nueva", toRuntime(block({ orientacion_texto: "horizontal" })), variables).layout)).not.toContain("textOrientation")
    const names = notationNames([{ type: "doc", content: table.layout }])
    const written = asJson(notationBlock(table, names))
    expect(Object.values(names.styles)).toContainEqual({ es_encabezado: true, orientacion_texto: "vertical" })
    const prepared = prepareDraft(toRuntime(asJson({ colores: names.colors, estilos: names.styles, tablas: { nueva: written } })) as PhpRecord)
    expect(canonicalJson(defineAnyBlock("nueva", (prepared.blocks as PhpRecord).nueva, variables))).toBe(canonicalJson(table))
    let message = ""
    try {
      defineAnyBlock("nueva", toRuntime(block({ orientacion_texto: "diagonal" })), variables)
    } catch (error) {
      if (!(error instanceof TemplateValidationError)) throw error
      message = Object.values(error.errors).flat().join("\n")
    }
    expect(message).toContain("blocks.nueva.diseño.0.filas.0.celdas.0.orientacion_texto: use «horizontal» o «vertical».")
  })
})
