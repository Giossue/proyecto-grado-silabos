// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { officialDefinition, officialSections } from "./officialTemplate"
import { phpShape, type PhpRecord } from "./phpValues"
import type { SyllabusTemplate } from "./templatePresentation"
import { templateExport } from "./templateReads"
import { RULE_CATALOG } from "./templateShortForm"
import { documentIsEmpty } from "./templateRehearsal"
import { expandBlock, normalizeBlock, normalizeFieldDocument, responseIsEmpty } from "./templateRuntime"

const here = __dirname

function file(name: string): string {
  return readFileSync(path.join(here, name), "utf8")
}

function officialTemplate(): SyllabusTemplate {
  const definition = officialDefinition()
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

describe("official template seed", () => {
  it("produces the same internal definition and sections as before", () => {
    expect(JSON.stringify(officialDefinition(), null, 2)).toBe(file("__fixtures__/official-definition.json"))
    expect(JSON.stringify(officialSections(), null, 2)).toBe(file("__fixtures__/official-sections.json"))
  })

  it("is written exactly as the Spanish export of the official template", () => {
    const seed = JSON.parse(file("officialTemplate.json")) as PhpRecord
    const exported = JSON.parse(JSON.stringify(phpShape(templateExport(new Request("https://silabos.ueb.edu.ec/"), officialTemplate(), officialDefinition())))) as PhpRecord
    expect(seed.$schema).toBe("./plantilla.schema.json")
    expect({ ...seed, $schema: null }).toEqual({ ...exported, $schema: null })
    expect(Object.keys(seed)).toEqual(Object.keys(exported))
    expect(file("officialTemplate.json")).toBe(`${JSON.stringify({ ...exported, $schema: "./plantilla.schema.json" }, null, 4)}\n`)
  })

  it("lets the units add weeks without tying them to the period weeks and titles the column «Semanas»", () => {
    const units = officialDefinition().blocks.unidades as PhpRecord
    expect((units.rules as PhpRecord[]).map((rule) => rule.code)).toEqual(["unidades_sin_nombre", "unidades_sin_semanas", "horas_unidades_no_coinciden"])
    const layout = JSON.stringify(units.layout)
    expect(layout).not.toContain("semanas_periodo")
    expect(layout).toContain('"text":"Semanas"')
  })

  it("draws point 8 like the official format, without the separator column: column widths and a smaller header, with and without APE", () => {
    const seed = JSON.parse(file("officialTemplate.json")) as PhpRecord
    const styles = seed.estilos as Record<string, PhpRecord>
    const tables = ((seed.tablas as PhpRecord).evaluacion as PhpRecord)["diseño"] as PhpRecord[]
    expect(tables).toHaveLength(2)
    for (const table of tables) {
      const header = ((table.filas as PhpRecord[])[0]!.celdas as PhpRecord[])
      expect(header.map((cell) => cell.anchos)).toEqual([[200], [140], [160], [140], [160]])
      expect(header.map((cell) => cell.texto ?? "")).toEqual(["INDICADORES", "PRIMER PARCIAL (PUNTOS)", "PONDERACIÓN", "SEGUNDO PARCIAL (PUNTOS)", "PONDERACIÓN"])
      expect((table.filas as PhpRecord[]).every((row) => (row.celdas as PhpRecord[]).length === 5)).toBe(true)
      for (const cell of header) expect(styles[cell.estilo as string]).toMatchObject({ fondo: "azul", color_texto_celda: "blanco", "tamaño_texto": 9 })
    }
  })

  it("prints the point 8 table that matches the APE hours, both without separator and with the official widths", () => {
    type Node = { type: string; text?: string; attrs?: PhpRecord; content?: Node[] }
    const text = (node: Node): string => node.text ?? (node.content ?? []).map(text).join(" ")
    const tablesFor = (practicas: string): Node[] =>
      (expandBlock({ type: "documentBlock", attrs: { kind: "evaluacion", props: {}, value: {} } }, { horas_practicas: practicas }, officialDefinition()) as Node[]).filter((node) => node.type === "table")
    for (const [practicas, rows, ape] of [["32", 6, true], ["0", 5, false]] as const) {
      const tables = tablesFor(practicas)
      expect(tables).toHaveLength(1)
      const table = tables[0]!
      expect(table.content).toHaveLength(rows)
      expect(text(table).includes("Aprendizaje práctico-experimental")).toBe(ape)
      const header = table.content![0]!.content!
      expect(header.map((cell) => cell.attrs?.colwidth)).toEqual([[200], [140], [160], [140], [160]])
      expect(header.map((cell) => cell.attrs?.backgroundColor)).toEqual(Array(5).fill("#4F81BD"))
      expect(JSON.stringify(header[0])).toContain('"fontSize":9')
    }
  })

  it("writes «Semanas» of point 6 in vertical and its small headers at a readable size", () => {
    const layout = JSON.stringify((officialDefinition().blocks.unidades as PhpRecord).layout)
    const cellOf = (text: string) => (layout.match(new RegExp(`\\{"type":"tableHeader","attrs":\\{[^}]*\\},"content":\\[\\{"type":"paragraph"[^\\]]*"text":"${text}"[^\\]]*\\]`)) ?? [""])[0]
    expect(cellOf("Semanas")).toContain('"textOrientation":"vertical"')
    for (const text of ["Semanas", "DOCENCIA", "ESTUDIANTE", "ACD", "APE", "AA"]) expect(cellOf(text), text).toContain('"fontSize":8')
  })

  it("justifies the content and prints the field names the official format prints, without repeating a section title", () => {
    const seed = JSON.parse(file("officialTemplate.json")) as PhpRecord
    expect(((seed.documento as PhpRecord).texto as PhpRecord).alineacion).toBe("justificado")
    expect(officialDefinition().hidden_labels).toEqual(["conducta_etica", "contribucion_perfil", "descripcion", "firmas", "habilidades_blandas", "resultados_aprendizaje", "unidades"])
    const sections = officialSections()
    const named = (key: string) => sections.find((section) => section.key === key)!.fields.filter((field) => field.label_in_document !== false && (field.label ?? "").trim() !== "").map((field) => field.label)
    expect(named("objetivos")).toEqual(["Objetivo general", "Objetivos específicos"])
    expect(named("revision")).toEqual([])
    for (const section of sections) {
      const shown = section.fields.filter((field) => field.label_in_document !== false && (field.label ?? "").trim() !== "")
      expect(shown.every((field) => field.label!.trim().toLowerCase() !== section.title.trim().toLowerCase()), section.key).toBe(true)
    }
  })

  it("answers the contribution level of point 9 with a circle in the form", () => {
    const seed = JSON.parse(file("officialTemplate.json")) as PhpRecord
    const rows = (((seed.tablas as PhpRecord).contribucion_perfil as PhpRecord).campos as PhpRecord).filas as PhpRecord
    expect((rows.campos as PhpRecord).nivel).toEqual({ tipo: "opciones", titulo: "Nivel de contribución", opciones: { alta: "ALTA (A)", media: "MEDIA (M)", baja: "BAJA (B)" }, mostrar_como: "círculo" })
    const value = (officialDefinition().blocks.contribucion_perfil as PhpRecord).value as PhpRecord
    expect(((value.filas as PhpRecord).items as { properties: PhpRecord }).properties.nivel).toMatchObject({ display: "círculo" })

    type Node = { type: string; text?: string; content?: Node[] }
    const text = (node: Node): string => node.text ?? (node.content ?? []).map(text).join("")
    const tableRows = (nodes: Node[]): Node[] => nodes.flatMap((node) => (node.type === "tableRow" ? [node] : tableRows(node.content ?? [])))
    const filas = [{ resultado: "Analiza datos", nivel: "media", perfil: "Aplica teorías" }]
    const printed = tableRows(expandBlock({ type: "documentBlock", attrs: { kind: "contribucion_perfil", props: {}, value: { filas } } }, {}, officialDefinition()) as Node[])
    expect(printed.at(-1)!.content!.map(text)).toEqual(["Analiza datos", "", "X", "", "Aplica teorías"])
  })

  it("declares the week number as a numbered whole number right after the contents, printed from the stored value", () => {
    const seed = JSON.parse(file("officialTemplate.json")) as PhpRecord
    const weeks = ((((seed.tablas as PhpRecord).unidades as PhpRecord).campos as PhpRecord).unidades as PhpRecord).campos as PhpRecord
    const columns = (weeks.semanas as PhpRecord).campos as PhpRecord
    expect(Object.keys(columns).slice(0, 3)).toEqual(["contenidos", "semana", "acd_h"])
    expect(columns.semana).toEqual({ tipo: "número", titulo: "Semanas", maximo: 52, decimales: 0, numerar: true })

    const definition = officialDefinition()
    const units = definition.blocks.unidades as PhpRecord
    expect(JSON.stringify(units.layout)).not.toContain('"counter"')
    const week = (semana: string) => ({ contenidos: "Tema", semana, acd_h: "", ape_h: "", aa_h: "", acd: "", ape: "", aa: "", evaluacion: "" })
    const value = { unidades: [{ nombre: "U", resultado: "R", semanas: [week("7"), week("")] }] }
    type Node = { type: string; text?: string; content?: Node[] }
    const text = (node: Node): string => node.text ?? (node.content ?? []).map(text).join("")
    const rows = (nodes: Node[]): Node[] => nodes.flatMap((node) => (node.type === "tableRow" ? [node] : rows(node.content ?? [])))
    const weekRows = rows(expandBlock({ type: "documentBlock", attrs: { kind: "unidades", props: {}, value } }, {}, definition) as Node[]).filter((row) => text(row.content![0]!) === "Tema")
    expect(weekRows.map((row) => text(row.content![1]!))).toEqual(["7", ""])
  })

  it("numbers the weeks of a new unidades value 1 to 16 and keeps a week number the teacher cleared", () => {
    const units = officialDefinition().blocks.unidades as PhpRecord
    const numbers = (value: unknown) => ((normalizeBlock("unidades", units, { kind: "unidades", props: [], value }).value as PhpRecord).unidades as PhpRecord[]).map((unit) => (unit.semanas as PhpRecord[]).map((week) => week.semana))

    expect(numbers([]).flat()).toEqual(Array.from({ length: 16 }, (_, index) => String(index + 1)))
    const stored = { unidades: [{ nombre: "U", resultado: "R", semanas: [{ semana: "3", acd_h: "2" }, { semana: "" }, { contenidos: "Nueva" }] }] }
    expect(numbers(stored)).toEqual([["3", "", "4"]])
    const week = (normalizeBlock("unidades", units, { kind: "unidades", props: [], value: stored }).value as { unidades: Array<{ semanas: PhpRecord[] }> }).unidades[0]!.semanas[0]
    expect(week).toEqual({ contenidos: "", semana: "3", acd_h: "2", ape_h: "", aa_h: "", acd: "", ape: "", aa: "", evaluacion: "" })
  })

  it("counts a new unidades table with only the suggested week numbers as empty, and prints those numbers where the stored field lacks them", () => {
    const definition = officialDefinition()
    const content = { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades", props: [], value: [] } }] }
    const held = normalizeFieldDocument(content, definition)
    expect(JSON.stringify(held)).toContain('"semana":"16"')
    expect(responseIsEmpty(content, held, definition)).toBe(true)
    expect(documentIsEmpty(held, definition)).toBe(true)

    type Node = { type: string; text?: string; content?: Node[] }
    const text = (node: Node): string => node.text ?? (node.content ?? []).map(text).join("")
    const rows = (nodes: Node[]): Node[] => nodes.flatMap((node) => (node.type === "tableRow" ? [node] : rows(node.content ?? [])))
    const week = { contenidos: "Tema", acd_h: "", ape_h: "", aa_h: "", acd: "", ape: "", aa: "", evaluacion: "" }
    const value = { unidades: [{ nombre: "U", resultado: "R", semanas: [week, week] }, { nombre: "V", resultado: "S", semanas: [{ ...week, semana: "" }, week] }] }
    const printed = rows(expandBlock({ type: "documentBlock", attrs: { kind: "unidades", props: {}, value } }, {}, definition) as Node[]).filter((row) => text(row.content![0]!) === "Tema")
    expect(printed.map((row) => text(row.content![1]!))).toEqual(["1", "2", "", "3"])
  })

  it("writes the specific objectives and the learning outcomes as lists with help, the same count, copied to the units", () => {
    const definition = officialDefinition()
    const value = (kind: string) => (definition.blocks[kind] as PhpRecord).value as PhpRecord
    const entry = (help: string) => ({ type: "string", maxLength: 1000, multiline: true, help, errorMessage: expect.any(String) })
    expect(value("objetivos_especificos").objetivos).toEqual({ type: "array", title: "objetivo", minItems: 1, maxItems: 8, initial: 1, items: entry("Escribe un objetivo específico.") })
    expect(value("resultados_aprendizaje").resultados).toEqual({
      type: "array",
      title: "resultado",
      minItems: 1,
      maxItems: 8,
      initial: 1,
      sameCountAs: "objetivos_especificos/objetivos",
      items: entry("Cada resultado se redacta a partir del objetivo específico con el mismo número (punto 3)."),
    })
    expect(((value("unidades").unidades as PhpRecord).items as { properties: PhpRecord }).properties.resultado).toMatchObject({ copyFrom: "resultados_aprendizaje/resultados" })
    const fields = officialSections().flatMap((section) => section.fields)
    for (const key of ["objetivos_especificos", "resultados_aprendizaje"]) {
      expect(JSON.stringify(fields.find((field) => field.key === key)!.content)).toContain(`"kind":"${key}"`)
      expect(definition.teacher_fields).toContain(key)
    }

    type Node = { type: string; text?: string; content?: Node[] }
    const text = (node: Node): string => node.text ?? (node.content ?? []).map(text).join("")
    const printed = expandBlock({ type: "documentBlock", attrs: { kind: "objetivos_especificos", props: {}, value: { objetivos: ["Analizar datos", "", "Diseñar redes"] } } }, {}, definition) as Node[]
    expect(printed.map((node) => node.type)).toEqual(["bulletList", "bulletList"])
    expect(printed.map((node) => node.content!.map((item) => [item.type, text(item)]))).toEqual([[["listItem", "Analizar datos"]], [["listItem", "Diseñar redes"]]])
  })

  it("tells the teacher in Correquisitos to write «Ninguno» when the subject has none, and no other field has help", () => {
    expect(officialDefinition().field_help).toEqual({ correquisitos_asignatura: "Si la asignatura no tiene correquisitos, escriba «Ninguno»." })
    const seed = JSON.parse(file("officialTemplate.json")) as { secciones: { campos: PhpRecord[] }[] }
    const corequisites = seed.secciones.flatMap((section) => section.campos).find((field) => field.clave === "correquisitos_asignatura")!
    expect(corequisites.ayuda).toBe("Si la asignatura no tiene correquisitos, escriba «Ninguno».")
  })

  it("keeps the six known rules by name", () => {
    expect(Object.keys(RULE_CATALOG)).toEqual(["semanas_maximas", "unidades_sin_nombre", "unidades_sin_semanas", "semanas_unidades_incompletas", "horas_unidades_no_coinciden", "libros_sin_titulo"])
  })
})
