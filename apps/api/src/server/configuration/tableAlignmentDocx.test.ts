// @vitest-environment node
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"
import JSZip from "jszip"
import { describe, expect, it } from "vitest"
import { drawnFormTables, sheetAlignChanges, tableGrids, withSheetAligns, withTableAligns } from "./tableAlignmentDocx"

const WORD = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`
const run = (text: string) => `<w:r><w:t>${text}</w:t></w:r>`
const field = (clave: string) => `<w:sdt><w:sdtPr><w:tag w:val='{"clave":"formulario:${clave}"}'/></w:sdtPr><w:sdtContent>${run("Campo")}</w:sdtContent></w:sdt>`
const p = (content: string, properties = "") => `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ""}${content}</w:p>`
const jc = (value: string) => `<w:jc w:val="${value}"/>`
const tc = (content: string, properties = "") => `<w:tc>${properties ? `<w:tcPr>${properties}</w:tcPr>` : ""}${content}</w:tc>`
const tr = (...cells: string[]) => `<w:tr>${cells.join("")}</w:tr>`
const caption = (clave: string) => `<w:tblPr><w:tblCaption w:val="{&quot;clave&quot;:&quot;formulario:${clave}&quot;}"/></w:tblPr>`
const tbl = (clave: string | null, ...rows: string[]) => `<w:tbl>${clave === null ? "" : caption(clave)}${rows.join("")}</w:tbl>`

const header = (text: string, attrs: Record<string, unknown> = {}) => ({ type: "tableHeader", attrs, content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const answer = (id: string, attrs: Record<string, unknown> = {}) => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: [{ type: "response", attrs: { id, kind: "texto", options: [], value: null } }] }] })
const row = (...content: unknown[]) => ({ type: "tableRow", content })
const grid = (aligns: { unidad?: string; nombre?: string; respuesta?: string; resultado?: string } = {}) => ({
  type: "table",
  content: [
    row(header("Unidad", { rowspan: 2, ...(aligns.unidad ? { textAlign: aligns.unidad } : {}) }), header("Nombre", { colspan: 2, ...(aligns.nombre ? { textAlign: aligns.nombre } : {}) }), answer("nombre", aligns.respuesta ? { textAlign: aligns.respuesta } : {})),
    row(header("Resultados", { colspan: 2 }), answer("resultado", aligns.resultado ? { textAlign: aligns.resultado } : {})),
  ],
})
const formWith = (cuadricula: unknown): TemplateForm =>
  ({ secciones: [{ clave: "s", titulo: "S", ia_puede_leer: true, preguntas: [{ clave: "unidades", nombre: "Unidades", tipo: "tabla", obligatoria: true, ajustes: { cuadricula } }, { clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true }] }] }) as TemplateForm

const drawn = (cells: { unidad?: string; nombre?: string; respuesta?: string; resultados?: string; resultado?: string } = {}) =>
  tbl(
    "unidades",
    tr(tc(p(run("Unidad"), cells.unidad), '<w:vMerge w:val="restart"/>'), tc(p(run("Nombre"), cells.nombre), '<w:gridSpan w:val="2"/>'), tc(p(field("unidades/nombre"), cells.respuesta) + p(run("Otra línea"), cells.respuesta))),
    tr(tc(p(""), "<w:vMerge/>"), tc(p(run("Resultados"), cells.resultados), '<w:gridSpan w:val="2"/>'), tc(p(field("unidades/resultado"), cells.resultado))),
  )

async function docx(body: string, margin?: string): Promise<Buffer> {
  const zip = new JSZip()
  zip.file("word/document.xml", `<w:document ${WORD}><w:body>${body}</w:body></w:document>`)
  if (margin !== undefined) zip.file("word/header1.xml", `<w:hdr ${WORD}>${margin}</w:hdr>`)
  return zip.generateAsync({ type: "nodebuffer" })
}

const partOf = async (bytes: Buffer, part = "word/document.xml") => (await JSZip.loadAsync(bytes)).file(part)!.async("string")
const cellsOf = (xml: string) => [...xml.matchAll(/<w:tc>(.*?)<\/w:tc>/g)].map(([, cell]) => cell!)
const alignsOf = (cell: string) => [...cell.matchAll(/<w:p(?:\/>|>(?:<w:pPr>(.*?)<\/w:pPr>)?)/g)].map(([, properties]) => /<w:jc w:val="(\w+)"\/>/.exec(properties ?? "")?.[1] ?? null)

describe("the alignment of the form tables in the Word sheet", () => {
  const grids = tableGrids(formWith(grid({ unidad: "center", respuesta: "justify", resultado: "right" })))

  it("takes the grid of every table question of the form", () => {
    expect(Object.keys(grids)).toEqual(["unidades"])
  })

  it("is written in every paragraph of every cell when the table has the shape of the grid, with merged cells", async () => {
    const xml = await partOf(await withTableAligns(await docx(drawn({ nombre: jc("center") })), grids))

    expect(cellsOf(xml).map(alignsOf)).toEqual([["center"], ["left"], ["both", "both"], [null], ["left"], ["right"]])
  })

  it("goes in the order Word asks for among the other paragraph properties, and left is written as left, over a style that centers", async () => {
    const centered = '<w:pStyle w:val="Centrado"/>'
    const table = tbl(
      "unidades",
      tr(tc(p(run("Unidad"), '<w:pStyle w:val="Tabla"/><w:spacing w:after="0"/><w:rPr><w:b/></w:rPr>'), '<w:vMerge w:val="restart"/>'), tc(p(run("Nombre"), `${centered}<w:spacing w:after="0"/>${jc("center")}`), '<w:gridSpan w:val="2"/>'), tc(p(field("unidades/nombre")))),
      tr(tc(p(""), "<w:vMerge/>"), tc(p(run("Resultados"), centered), '<w:gridSpan w:val="2"/>'), tc(p(field("unidades/resultado")))),
    )

    const xml = await partOf(await withTableAligns(await docx(table), grids))

    expect(xml).toContain(`<w:pPr><w:pStyle w:val="Tabla"/><w:spacing w:after="0"/>${jc("center")}<w:rPr><w:b/></w:rPr></w:pPr>${run("Unidad")}`)
    expect(xml).toContain(`<w:pPr>${centered}<w:spacing w:after="0"/>${jc("left")}</w:pPr>${run("Nombre")}`)
    expect(xml).toContain(`<w:pPr>${centered}${jc("left")}</w:pPr>${run("Resultados")}`)
  })

  it("is written also in the headers, and leaves alone the tables that are not of a table question", async () => {
    const other = tbl(null, tr(tc(p(field("unidades/nombre"))))) + tbl("tema", tr(tc(p(run("Tema"))))) + tbl("borrada", tr(tc(p(run("Nada")))))
    const bytes = await docx(other, drawn())

    const written = await withTableAligns(bytes, grids)

    expect(await partOf(written)).toBe(await partOf(bytes))
    expect(cellsOf(await partOf(written, "word/header1.xml")).map(alignsOf)).toEqual([["center"], ["left"], ["both", "both"], [null], ["left"], ["right"]])
  })

  it("keeps the same file when there is nothing to change, or no table of the form", async () => {
    const bytes = await docx(drawn({ unidad: jc("center"), nombre: jc("left"), respuesta: jc("both"), resultados: jc("left"), resultado: jc("right") }))
    const plain = await docx(tbl(null, tr(tc(p(field("unidades/nombre"))))) + tbl("tema", tr(tc(p(run("Tema"))))) + p(run("Texto")))

    expect(await withTableAligns(bytes, grids)).toBe(bytes)
    expect(await withTableAligns(plain, grids)).toBe(plain)
  })

  it("aligns only the cells with a field when the table no longer has the shape of the grid", async () => {
    const changed = tbl("unidades", tr(tc(p(run("Unidad"), jc("right"))), tc(p(run("Nombre"))), tc(p(field("unidades/resultado")))), tr(tc(p(run("Extra"), jc("both"))), tc(p(field("unidades/nombre"))), tc(p(""))))

    const xml = await partOf(await withTableAligns(await docx(changed), grids))

    expect(cellsOf(xml).map(alignsOf)).toEqual([["right"], [null], ["right"], ["both"], ["both"], [null]])
  })

  it("reads what changed in the sheet against the grid it was opened with: right, end, both, distribute, start and none", async () => {
    const opened = grid({ unidad: "center", nombre: "right", respuesta: "justify", resultado: "right" })
    const sheet = drawn({ unidad: jc("start"), nombre: jc("end"), respuesta: jc("distribute"), resultado: jc("center") })

    const read = await sheetAlignChanges(await docx(sheet), tableGrids(formWith(opened)))

    expect(read).toEqual({
      changes: {
        unidades: [
          { row: 0, column: 0, rowspan: 2, colspan: 1, response: null, align: null },
          { row: 1, column: 3, rowspan: 1, colspan: 1, response: "resultado", align: "center" },
        ],
      },
      mismatched: [],
    })
  })

  it("counts a cell as changed when any of its paragraphs is aligned otherwise, taking the first that differs", async () => {
    const sheet = drawn({ unidad: jc("center"), respuesta: jc("both"), resultado: jc("right") })
      .replace(p(run("Unidad"), jc("center")), p(run("Unidad"), jc("center")) + p(run("Dos"), jc("right")) + p(run("Tres"), jc("both")))
      .replace(p(run("Otra línea"), jc("both")), p(run("Otra línea"), jc("center")))

    expect(await sheetAlignChanges(await docx(sheet), grids)).toEqual({
      changes: {
        unidades: [
          { row: 0, column: 0, rowspan: 2, colspan: 1, response: null, align: "right" },
          { row: 0, column: 3, rowspan: 1, colspan: 1, response: "nombre", align: "center" },
        ],
      },
      mismatched: [],
    })
  })

  it("reads nothing new from a sheet just written with the grid", async () => {
    const written = await withTableAligns(await docx(drawn({ nombre: jc("both") })), grids)

    expect(await sheetAlignChanges(written, grids)).toEqual({ changes: {}, mismatched: [] })
  })

  it("reads only the cells with a field when the table no longer has the shape of the grid, and says which table", async () => {
    const changed = tbl("unidades", tr(tc(p(run("Unidad"), jc("right"))), tc(p(field("unidades/resultado"), jc("left"))), tc(p(field("unidades/nombre"), jc("both")))))

    expect(await sheetAlignChanges(await docx(changed), grids)).toEqual({ changes: { unidades: [{ row: 1, column: 3, rowspan: 1, colspan: 1, response: "resultado", align: null }] }, mismatched: ["unidades"] })
  })

  it("lists the questions of the tables drawn in the sheet", async () => {
    expect(await drawnFormTables(await docx(drawn() + tbl(null, tr(tc(p(""))))))).toEqual(["unidades"])
    expect(await drawnFormTables(await docx(p(run("Sin tablas"))))).toEqual([])
  })

  it("copies to the form the cells changed in the sheet, by their field or their place, and keeps the rest", () => {
    const current = formWith(grid({ unidad: "center", nombre: "justify", respuesta: "justify" }))

    const next = withSheetAligns(current, { unidades: [{ row: 0, column: 0, rowspan: 2, colspan: 1, response: null, align: null }, { row: 5, column: 5, rowspan: 1, colspan: 1, response: "resultado", align: "center" }] })

    expect(next.secciones[0]!.preguntas[0]).toEqual({ ...current.secciones[0]!.preguntas[0], ajustes: { cuadricula: grid({ nombre: "justify", respuesta: "justify", resultado: "center" }) } })
    expect(next.secciones[0]!.preguntas[1]).toBe(current.secciones[0]!.preguntas[1])
    expect(withSheetAligns(current, {})).toEqual(current)
  })
})
