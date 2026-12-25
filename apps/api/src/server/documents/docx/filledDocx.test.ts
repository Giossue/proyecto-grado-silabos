// @vitest-environment node
import JSZip from "jszip"
import { describe, expect, it } from "vitest"
import type { PhpRecord } from "../../configuration/phpValues"
import { fillDocx, type DocxValues } from "./filledDocx"

const SPACES = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`
const SECTION = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:left="1000" w:right="906"/></w:sectPr>`
const RELATIONS = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="media/muestra.png"/></Relationships>`
const TYPES = `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/></Types>`

const run = (text: string, properties = "") => `<w:r>${properties}<w:t>${text}</w:t></w:r>`
const field = (clave: string, properties = "") => `<w:sdt><w:sdtPr><w:id w:val="1"/><w:alias w:val="Campo"/><w:tag w:val='{"clave":"${clave}"}'/><w:lock w:val="contentLocked"/></w:sdtPr><w:sdtContent>${run("Campo", properties)}</w:sdtContent></w:sdt>`
const p = (content: string, properties = "") => `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ""}${content}</w:p>`
const text = (value: string, ...marks: PhpRecord[]): PhpRecord => ({ type: "text", text: value, marks })
const paragraph = (...content: PhpRecord[]): PhpRecord => ({ type: "paragraph", content })
const said = (...lines: string[]): PhpRecord[] => lines.map((line) => paragraph(text(line)))
const cell = (value: string, attrs: PhpRecord = {}): PhpRecord => ({ type: "tableCell", attrs, content: said(value) })
const table = (...rows: PhpRecord[][]): PhpRecord => ({ type: "table", content: rows.map((content) => ({ type: "tableRow", content })) })

async function zipOf(body: string, header?: string): Promise<Buffer> {
  const zip = new JSZip()
  zip.file("[Content_Types].xml", TYPES)
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document ${SPACES}><w:body>${body}${SECTION}</w:body></w:document>`)
  if (header !== undefined) {
    zip.file("word/header1.xml", `<?xml version="1.0"?><w:hdr ${SPACES}>${header}</w:hdr>`)
    zip.file("word/_rels/header1.xml.rels", RELATIONS)
  }
  return zip.generateAsync({ type: "nodebuffer" })
}

async function filled(body: string, answers: Record<string, PhpRecord[]> = {}, values: Partial<DocxValues> = {}, header?: string): Promise<JSZip> {
  return JSZip.loadAsync(await fillDocx(await zipOf(body, header), { answers: new Map(Object.entries(answers)), tables: new Map(), variables: {}, logo: null, ...values }))
}

const plain = (xml: string) => xml.replaceAll(' xml:space="preserve"', "").replaceAll("<w:rPr/>", "").replaceAll("<w:pPr/>", "").replaceAll("<w:p></w:p>", "<w:p/>")

async function bodyOf(body: string, answers: Record<string, PhpRecord[]> = {}, variables: Record<string, string> = {}): Promise<string> {
  const xml = await (await filled(body, answers, { variables })).file("word/document.xml")!.async("string")
  return plain(/<w:body>(.*)<w:sectPr>/s.exec(xml)![1]!)
}

describe("the fields of the Word document", () => {
  it("become their value, with the look given to the field, and nothing when there is none", async () => {
    const look = `<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>`
    expect(await bodyOf(p(run("Carrera: ") + field("sistema:nombre_carrera", look) + run(".")), {}, { nombre_carrera: "Software" })).toBe(p(run("Carrera: ") + run("Software", look) + run(".")))
    expect(await bodyOf(p(run("Tema: ") + field("formulario:tema", look)), { tema: said("Redes") })).toBe(p(run("Tema: ") + run("Redes", look)))
    expect(await bodyOf(p(field("formulario:otra") + field("sistema:otra") + run("fin")))).toBe(p(run("fin")))
  })

  it("take the look of what is seen in the sheet, not of an empty text before it", async () => {
    const [plainLook, seen] = [`<w:rPr><w:b w:val="0"/></w:rPr>`, `<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>`]
    const formatted = field("formulario:tema", seen).replace("<w:sdtContent>", `<w:sdtContent><w:r>${plainLook}</w:r>`)
    expect(await bodyOf(p(formatted), { tema: said("Redes") })).toBe(p(run("Redes", seen)))
  })

  it("do not stretch the short lines of an answer in a justified paragraph", async () => {
    const zip = await JSZip.loadAsync(await zipOf(p(field("formulario:a"), `<w:jc w:val="both"/>`)))
    zip.file("word/settings.xml", `<w:settings ${SPACES}><w:compat><w:compatSetting w:name="compatibilityMode" w:val="12"/></w:compat></w:settings>`)
    const bytes = await zip.generateAsync({ type: "nodebuffer" })
    const settings = await (await JSZip.loadAsync(await fillDocx(bytes, { answers: new Map([["a", said("Uno", "Dos")]]), tables: new Map(), variables: {}, logo: null }))).file("word/settings.xml")!.async("string")
    expect(settings).toContain(`<w:compat><w:doNotExpandShiftReturn/><w:compatSetting w:name="compatibilityMode" w:val="12"/></w:compat>`)
  })

  it("keep the marks of the answer and its line breaks", async () => {
    const answer = [paragraph(text("Uno ", { type: "bold" }), text("dos", { type: "textStyle", attrs: { color: "#C00000" } }), { type: "hardBreak" }, text("tres", { type: "underline" }))]
    expect(await bodyOf(p(field("formulario:a")), { a: answer })).toBe(
      p(`<w:r><w:rPr><w:b/><w:bCs/></w:rPr><w:t>Uno </w:t></w:r><w:r><w:rPr><w:color w:val="C00000"/></w:rPr><w:t>dos</w:t></w:r><w:r><w:br/></w:r><w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>tres</w:t></w:r>`),
    )
    expect(await bodyOf(p(field("sistema:firma")), {}, { firma: "\n\nFirmado" })).toBe(p(`<w:r><w:br/></w:r><w:r><w:br/><w:t>Firmado</w:t></w:r>`))
  })

  it("open as many paragraphs as the answer has, around the text of theirs", async () => {
    const jc = `<w:jc w:val="both"/>`
    expect(await bodyOf(p(run("Antes ") + field("formulario:a") + run(" después"), jc), { a: said("Uno", "Dos", "Tres") })).toBe(p(run("Antes ") + run("Uno"), jc) + p(run("Dos"), jc) + p(run("Tres") + run(" después"), jc))
    expect(await bodyOf(p(field("formulario:a") + field("formulario:b")), { a: said("Uno", "Dos"), b: said("Tres", "Cuatro") })).toBe(p(run("Uno")) + p(run("Dos") + run("Tres")) + p(run("Cuatro")))
  })

  it("write lists with their marks", async () => {
    const item = (value: string, ...more: PhpRecord[]): PhpRecord => ({ type: "listItem", content: [...said(value), ...more] })
    const list: PhpRecord = { type: "orderedList", content: [item("Uno", { type: "bulletList", content: [item("Dentro")] }), item("Dos")] }
    const xml = await bodyOf(p(field("formulario:a")), { a: [list] })
    expect([...xml.matchAll(/<w:t>([^<]*)<\/w:t>/g)].map(([, found]) => found)).toEqual(["1.", "Uno", "•", "Dentro", "2.", "Dos"])
    expect(xml).toContain(`<w:ind w:left="720" w:hanging="360"/>`)
  })

  it("keep the indent of the sheet in the lists and the tables of an answer", async () => {
    const list: PhpRecord = { type: "bulletList", content: [{ type: "listItem", content: [...said("Uno"), { type: "bulletList", content: [{ type: "listItem", content: said("Dentro") }] }] }] }
    const xml = await bodyOf(p(field("formulario:a"), `<w:ind w:left="709" w:firstLine="200"/>`), { a: [...said("Antes"), list, table([cell("Dos"), cell("Tres")])] })
    expect([...xml.matchAll(/<w:ind [^>]*>/g)].map(([found]) => found)).toEqual([`<w:ind w:left="709" w:firstLine="200"/>`, `<w:ind w:left="1069" w:hanging="360"/>`, `<w:ind w:left="1429" w:hanging="360"/>`])
    expect(xml).toContain(`<w:tblW w:w="9291" w:type="dxa"/><w:tblInd w:w="709" w:type="dxa"/>`)
    expect([...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(([, width]) => Number(width))).toEqual([4646, 4646])
  })

  it("stay out of the other content controls", async () => {
    const other = `<w:sdt><w:sdtPr><w:tag w:val="otro"/></w:sdtPr><w:sdtContent>${run("Igual")}</w:sdtContent></w:sdt>`
    expect(await bodyOf(p(other))).toBe(p(other))
  })

  it("work also in a content control that wraps whole paragraphs, and inside another field", async () => {
    const block = `<w:sdt><w:sdtPr><w:tag w:val='{"clave":"formulario:a"}'/></w:sdtPr><w:sdtContent>${p(run("Campo"), `<w:jc w:val="center"/>`)}</w:sdtContent></w:sdt>`
    expect(await bodyOf(block, { a: said("Uno", "Dos") })).toBe(p(run("Uno"), `<w:jc w:val="center"/>`) + p(run("Dos"), `<w:jc w:val="center"/>`))
    const nested = `<w:sdt><w:sdtPr><w:tag w:val='{"clave":"formulario:a"}'/></w:sdtPr><w:sdtContent>${field("formulario:b")}</w:sdtContent></w:sdt>`
    expect(await bodyOf(p(nested), { a: said("Uno"), b: said("Dos") })).toBe(p(run("Uno")))
  })
})

describe("a table in the Word document", () => {
  const grid = table([cell("Unidad", { rowspan: 2, backgroundColor: "#C3D4EA", bold: true }), cell("Horas", { colspan: 2, textAlign: "center" })], [cell("ACD"), cell("APE")], [cell("Uno"), cell("2"), cell("3")])

  it("is drawn as the form has it: merged cells, colors, bold and alignment", async () => {
    const xml = await bodyOf(p(field("formulario:a", `<w:rPr><w:b/><w:sz w:val="16"/></w:rPr>`)), { a: [grid] })
    expect(xml.startsWith("<w:tbl>")).toBe(true)
    expect(xml.endsWith("</w:tbl><w:p/>")).toBe(true)
    expect([...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(([, width]) => Number(width))).toEqual([3333, 3333, 3333])
    expect(xml.match(/<w:tr>/g)).toHaveLength(3)
    expect(xml.match(/<w:vMerge w:val="restart"\/>/g)).toHaveLength(1)
    expect(xml.match(/<w:vMerge w:val="continue"\/>/g)).toHaveLength(1)
    expect(xml).toContain(`<w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:t>Horas</w:t>`)
    expect(xml).toContain(`<w:shd w:val="clear" w:color="auto" w:fill="C3D4EA"/>`)
    expect(xml).toContain(`<w:r><w:rPr><w:b/><w:bCs/><w:sz w:val="16"/></w:rPr><w:t>Unidad</w:t></w:r>`)
  })

  it("leaves the text around it in its own paragraphs, and never two tables together", async () => {
    const around = await bodyOf(p(run("Antes") + field("formulario:a") + run("Después")), { a: [table([cell("Uno")])] })
    expect(around.replace(/<w:tbl>.*?<\/w:tbl>/gs, "[tabla]")).toBe(`${p(run("Antes"))}[tabla]${p(run("Después"))}`)
    const two = await bodyOf(p(field("formulario:a")) + p(field("formulario:b")), { a: [table([cell("Uno")]), { type: "paragraph" }, table([cell("Dos")])], b: [table([cell("Tres")])] })
    expect(two.replace(/<w:tbl>.*?<\/w:tbl>/gs, "[tabla]")).toBe("[tabla]<w:p/>[tabla]<w:p/>[tabla]<w:p/>")
  })

  it("fits a cell of the document, which still ends in a paragraph", async () => {
    const host = `<w:tbl><w:tr><w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${p(field("formulario:a"))}</w:tc></w:tr></w:tbl>`
    const xml = await bodyOf(host, { a: [table([cell("Uno"), cell("Dos", { colwidth: [300] })])] })
    expect(xml).toContain("</w:tbl><w:p/></w:tc>")
    expect([...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(([, width]) => Number(width))).toEqual([2000, 2000])
  })

  it("uses the width of its own sheet, and keeps the section break", async () => {
    const wide = `<w:sectPr><w:pgSz w:w="16838" w:h="11906"/><w:pgMar w:left="838" w:right="1000"/></w:sectPr>`
    const xml = await bodyOf(p(field("formulario:a"), wide) + p(run("Otra hoja")), { a: [table([cell("Uno")])] })
    expect(xml).toContain(`<w:gridCol w:w="15000"/>`)
    expect(xml.replace(/<w:tbl>.*?<\/w:tbl>/gs, "[tabla]")).toBe(`[tabla]${p("", wide)}${p(run("Otra hoja"))}`)
  })
})

describe("a table drawn in the Word document", () => {
  const tc = (content: string, properties = "") => `<w:tc>${properties ? `<w:tcPr>${properties}</w:tcPr>` : ""}${content === "" ? "<w:p/>" : p(content)}</w:tc>`
  const tr = (...cells: string[]) => `<w:tr>${cells.join("")}</w:tr>`
  const tbl = (...rows: string[]) => `<w:tbl>${rows.join("")}</w:tbl>`
  const blue = `<w:shd w:val="clear" w:fill="4F81BD"/>`
  const bold = `<w:rPr><w:b/></w:rPr>`
  const drawn = async (body: string, tables: DocxValues["tables"]) => plain(/<w:body>(.*)<w:sectPr>/s.exec(await (await filled(body, {}, { tables })).file("word/document.xml")!.async("string"))![1]!)

  it("keeps its look and repeats its row once per answer, with the totals under them", async () => {
    const sheet = tbl(
      tr(tc(run("Autor", bold), blue), tc(run("Horas", bold), blue)),
      tr(tc(field("formulario:libros/autor", bold)), tc(field("formulario:libros/horas"))),
      tr(tc(run("Total")), tc(field("formulario:libros/suma"))),
    )
    const copy = { celdas: { suma: "5" }, filas: { fila: [{ autor: "Cervantes\nSaavedra", horas: "2" }, { autor: "Montalvo", horas: "" }, { autor: "", horas: "3" }] } }
    expect(await drawn(p(run("Antes")) + sheet + p(run("Después")), new Map([["libros", [copy]]]))).toBe(
      p(run("Antes")) +
        tbl(
          tr(tc(run("Autor", bold), blue), tc(run("Horas", bold), blue)),
          tr(tc(run("Cervantes", bold) + `<w:r>${bold}<w:br/><w:t>Saavedra</w:t></w:r>`), tc(run("2"))),
          tr(tc(run("Montalvo", bold)), tc("")),
          tr(tc(""), tc(run("3"))),
          tr(tc(run("Total")), tc(run("5"))),
        ) +
        p(run("Después")),
    )
  })

  it("is drawn once per table that the teacher added", async () => {
    const sheet = (number: string, name: string, ...weeks: string[]) => tbl(tr(tc(run("Unidad ") + number), tc(name)), ...weeks.map((week) => tr(tc(week))))
    const body = sheet(field("formulario:unidades/numero_tabla"), field("formulario:unidades/nombre"), field("formulario:unidades/numero_semana"))
    const copies = [
      { celdas: { numero_tabla: "1", nombre: "Redes" }, filas: { semana: [{ numero_semana: "1" }, { numero_semana: "2" }] } },
      { celdas: { numero_tabla: "2", nombre: "Web" }, filas: { semana: [{ numero_semana: "3" }] } },
    ]
    expect(await drawn(body + p(run("Fin")), new Map([["unidades", copies]]))).toBe(sheet(run("1"), run("Redes"), run("1"), run("2")) + "<w:p/>" + sheet(run("2"), run("Web"), run("3")) + p(run("Fin")))
  })

  describe("joins a cell with the one above", () => {
    const start = `<w:vMerge w:val="restart"/>`
    const more = `<w:vMerge w:val="continue"/>`
    const line = (profile: string) => tr(tc(field("formulario:niveles/resultado")), profile)
    const values = (...joined: number[]): DocxValues["tables"] =>
      new Map([["niveles", [{ celdas: {}, filas: { fila: ["A", "B", "C", "D"].map((resultado, index) => ({ resultado, perfil: joined.includes(index) ? "" : `P${resultado}` })) }, unidas: { perfil: joined } }]]])
    const printed = (...cells: Array<[string, string?]>) => tbl(...cells.map(([content, properties], index) => tr(tc(run("ABCD"[index]!)), tc(content, properties))))

    it("with the look that the sheet gives to it", async () => {
      const look = (merge: string) => `<w:tcW w:w="900" w:type="dxa"/><w:gridSpan w:val="2"/>${merge}<w:shd w:fill="DBE5F1"/><w:vAlign w:val="center"/>`
      expect(await drawn(tbl(line(tc(field("formulario:niveles/perfil", bold), look("")))), values(1, 2))).toBe(
        printed([run("PA", bold), look(start)], ["", look(more)], ["", look(more)], [run("PD", bold), look("")]),
      )
      expect(await drawn(tbl(line(tc(field("formulario:niveles/perfil")))), values(1, 3))).toBe(printed([run("PA"), start], ["", more], [run("PC"), start], ["", more]))
    })

    it("and prints it apart, as always, if the sheet puts something else in that cell", async () => {
      const apart = async (content: string, shown: (value: string) => string, properties = "") =>
        expect(await drawn(tbl(line(tc(content, properties))), values(1))).toBe(printed(...["PA", "", "PC", "PD"].map((value): [string, string] => [shown(value), properties])))
      const profile = field("formulario:niveles/perfil")
      await apart(run("Perfil: ") + profile, (value) => run("Perfil: ") + (value && run(value)))
      await apart(profile + field("sistema:otra"), (value) => value && run(value))
      await apart(profile, (value) => value && run(value), more)
      await apart(profile + `<w:r><w:drawing/></w:r>`, (value) => (value && run(value)) + `<w:r><w:drawing/></w:r>`)
    })

    it("and prints it apart if the sheet uses more than one row for each answer", async () => {
      const two = tbl(tr(tc(field("formulario:niveles/resultado"))), tr(tc(field("formulario:niveles/perfil"))))
      expect(await drawn(two, values(1))).not.toContain("vMerge")
    })
  })

  it("takes the width of its columns from its cells, not from the grid that the editor left behind", async () => {
    const wide = (width: number, span = 1) => `<w:tcW w:w="${width}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}`
    const grid = (...widths: number[]) => `<w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>`
    const rows = (value: string) => tr(tc(run("Horas"), wide(1000, 2)), tc(value, wide(5000))) + tr(tc(run("ACD"), wide(400)), tc(run("AA"), wide(600)), tc("", wide(5000)))
    const copy = { celdas: { tema: "Redes" }, filas: {} }
    expect(await drawn(tbl(grid(10, 10, 10) + rows(field("formulario:u/tema"))), new Map([["u", [copy]]]))).toBe(tbl(grid(400, 600, 5000) + rows(run("Redes"))))
  })

  it("is left blank when its question is no longer in the form, and fills its cells also out of the table", async () => {
    expect(await drawn(tbl(tr(tc(field("formulario:borrada/autor")))), new Map())).toBe(tbl(tr(tc(""))))
    expect(await drawn(p(run("Suma: ") + field("formulario:libros/suma")), new Map([["libros", [{ celdas: { suma: "5" }, filas: {} }]]]))).toBe(p(run("Suma: ") + run("5")))
  })
})

describe("a wide sheet at the end", () => {
  const wide = `<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:left="838" w:right="1000"/></w:sectPr>`
  const documentOf = async (body: string, answers: Record<string, PhpRecord[]> = {}) => plain(/<w:body>(.*)<\/w:body>/s.exec(await (await filled(body, answers)).file("word/document.xml")!.async("string"))![1]!)

  it("does not leave a blank sheet behind", async () => {
    expect(await documentOf(p(run("Ancha"), wide) + p("") + p(""))).toBe(p(run("Ancha")) + wide)
    expect(await documentOf(p(run("Ancha"), wide) + p(field("formulario:a")))).toBe(p(run("Ancha")) + wide)
    expect(await documentOf(p(field("formulario:a"), wide) + p(""), { a: [table([cell("Uno")])] })).toMatch(/<\/w:tbl><w:p\/><w:sectPr><w:pgSz w:w="16838"/)
  })

  it("keeps what comes after it", async () => {
    for (const body of [p(run("Ancha"), wide) + p(run("Otra")), p(run("Ancha"), wide) + p(`<w:r><w:br w:type="page"/></w:r>`), p(run("Única")) + "<w:p/>"]) expect(await documentOf(body)).toBe(body + SECTION)
    expect(await documentOf(p(run("Ancha"), wide) + p(field("formulario:a")), { a: said("Algo") })).toBe(p(run("Ancha"), wide) + p(run("Algo")) + SECTION)
  })
})

describe("the logo of the faculty", () => {
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4z8DwHwQBEvwD/QzSyDEAAAAASUVORK5CYII=", "base64")
  const drawing = (name: string) => p(`<w:r><w:drawing><wp:inline><wp:extent cx="1000" cy="1000"/><wp:docPr id="1" name="x" descr="${name}"/><a:graphic><a:blip r:embed="rId1"/><a:xfrm><a:ext cx="1000" cy="1000"/></a:xfrm></a:graphic></wp:inline></w:drawing></w:r>`)

  it("takes the place of the sample, without changing its shape", async () => {
    const zip = await filled(p(run("Cuerpo")), {}, { logo: PNG }, drawing("logo_facultad") + drawing("otra"))
    const header = await zip.file("word/header1.xml")!.async("string")
    expect(header.match(/r:embed="[^"]*"/g)).toEqual(['r:embed="rIdLogoFacultad"', 'r:embed="rId1"'])
    expect(header).toContain(`<wp:extent cx="1000" cy="500"/>`)
    expect(header).toContain(`<a:ext cx="1000" cy="500"/>`)
    expect(await zip.file("word/_rels/header1.xml.rels")!.async("string")).toContain(`Target="media/logo_facultad.png"`)
    expect(await zip.file("word/media/logo_facultad.png")!.async("nodebuffer")).toEqual(PNG)
  })

  it("leaves the sample when there is no logo", async () => {
    const zip = await filled(p(run("Cuerpo")), {}, {}, drawing("logo_facultad"))
    expect(await zip.file("word/header1.xml")!.async("string")).toContain('r:embed="rId1"')
  })
})

describe("the QR of an electronic signature", () => {
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4z8DwHwQBEvwD/QzSyDEAAAAASUVORK5CYII=", "base64")

  it("goes before the text of the signature, in the place of its variable", async () => {
    const zip = await filled(p(run("Firma: ") + field("sistema:firma_docente") + field("sistema:firma_coordinador")), {}, {
      variables: { firma_docente: "\n\nFirmado electrónicamente por ANA", firma_coordinador: "\n\nFirmado electrónicamente por LUIS" },
      images: { firma_docente: PNG },
    })
    const body = await zip.file("word/document.xml")!.async("string")

    expect(body.match(/r:embed="[^"]*"/g)).toEqual(['r:embed="rIdFirma1"'])
    expect(body.indexOf("rIdFirma1")).toBeLessThan(body.indexOf("Firmado electrónicamente por ANA"))
    expect(body).toContain("Firmado electrónicamente por LUIS")
    expect(body).toContain('<wp:extent cx="685800" cy="342900"/>')
    expect(await zip.file("word/_rels/document.xml.rels")!.async("string")).toContain('Id="rIdFirma1"')
    expect(await zip.file("word/media/firma_1.png")!.async("nodebuffer")).toEqual(PNG)
  })

  it("leaves only the text when the signature has no QR", async () => {
    const body = await (await filled(p(field("sistema:firma_docente")), {}, { variables: { firma_docente: "Firmado" } })).file("word/document.xml")!.async("string")

    expect(body).not.toContain("w:drawing")
    expect(body).toContain("Firmado")
  })
})

describe("the tables of a question that is not shown", () => {
  const titled = (clave: string, content: string) => `<w:tbl><w:tblPr><w:tblCaption w:val='{"clave":"formulario:${clave}"}'/></w:tblPr><w:tr><w:tc>${content}</w:tc></w:tr></w:tbl>`
  const untitled = (content: string) => `<w:tbl><w:tr><w:tc>${content}</w:tc></w:tr></w:tbl>`
  const printed = async (body: string, ...hidden: string[]) => {
    const xml = await (await filled(body, {}, { hidden: new Set(hidden) })).file("word/document.xml")!.async("string")
    return plain(/<w:body>(.*)<w:sectPr>/s.exec(xml)![1]!).replace(/<w:tblPr>.*?<\/w:tblPr>/gs, "").replace(/<[^>]+>/g, (tag) => (tag.startsWith("<w:tbl>") ? "[" : tag === "</w:tbl>" ? "]" : tag === "</w:p>" ? "/" : tag === "<w:p/>" ? "_/" : ""))
  }

  it("goes with the blank line after it, whether it only has text or also has fields", async () => {
    const both = p(run("8.")) + titled("con", p(run("2.5"))) + p("") + titled("sin", p(run("3.5"))) + p(run("Escala"))
    expect(await printed(both)).toBe("8./[2.5/]_/[3.5/]Escala/")
    expect(await printed(both, "con")).toBe("8./[3.5/]Escala/")
    expect(await printed(both, "sin")).toBe("8./[2.5/]_/Escala/")
    expect(await printed(p(run("9.")) + untitled(p(field("formulario:perfil/nivel"))) + p(run("Fin")), "perfil")).toBe("9./Fin/")
  })

  it("stays when another question of the form still shows in it, and its cell always keeps a line", async () => {
    expect(await printed(untitled(p(field("formulario:uno/a")) + p(field("formulario:dos/b"))) + p(run("Fin")), "uno")).toBe("[_/_/]Fin/")
    expect(await printed(untitled(titled("con", p(run("2.5")))) + p(run("Fin")), "con")).toBe("[_/]Fin/")
  })
})

describe("encabezado de cada parte del documento", () => {
  const size = { vertical: '<w:pgSz w:w="11906" w:h="16838"/>', horizontal: '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' }
  const header = (id: string, type = "default") => `<w:headerReference w:type="${type}" r:id="${id}"/>`
  const part = (orientation: keyof typeof size, references = "") => p(run("Texto"), `<w:sectPr>${references}${size[orientation]}</w:sectPr>`)
  const headersOf = async (body: string) => {
    const xml = await (await filled(body)).file("word/document.xml")!.async("string")
    return [...xml.matchAll(/<w:sectPr>.*?<\/w:sectPr>/gs)].map(([section]) => [...section.matchAll(/r:id="(\w+)"/g)].map(([, id]) => id))
  }

  it("una hoja vertical tras una horizontal vuelve al encabezado vertical, y no al que quedaría fuera de la hoja", async () => {
    expect(await headersOf(part("vertical", header("rId10")) + part("horizontal", header("rId11")) + p(run("Fin")))).toEqual([["rId10"], ["rId11"], ["rId10"]])
  })

  it("no toca las partes que ya tienen el suyo ni las que heredan uno de su misma orientación", async () => {
    expect(await headersOf(part("vertical", header("rId10")) + part("vertical") + part("horizontal", header("rId11")) + part("horizontal") + part("vertical", header("rId12")) + p(run("Fin")))).toEqual([["rId10"], [], ["rId11"], [], ["rId12"], []])
  })

  it("sin un encabezado de su orientación deja el heredado, y cada tipo se mira por separado", async () => {
    expect(await headersOf(part("horizontal", header("rId11")) + p(run("Fin")))).toEqual([["rId11"], []])
    expect(await headersOf(part("vertical", header("rId10") + header("rId13", "first")) + part("horizontal", header("rId11")) + p(run("Fin")))).toEqual([["rId10", "rId13"], ["rId11"], ["rId10"]])
  })
})

describe("copias de una tabla que se repite", () => {
  it("cada copia conserva los atributos y el formato de la muestra, sin mezclar sus respuestas", async () => {
    const grid = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tr w:rsidR="00A1"><w:tc><w:tcPr><w:shd w:val="clear" w:fill="D9E2F3"/></w:tcPr>${p(field("formulario:unidades/nombre", "<w:rPr><w:b/></w:rPr>"))}</w:tc></w:tr></w:tbl>`
    const copies = ["Uno", "Dos", "Tres"].map((nombre) => ({ celdas: { nombre }, filas: {} }))
    const xml = await (await filled(grid, {}, { tables: new Map([["unidades", copies]]) as DocxValues["tables"] })).file("word/document.xml")!.async("string")
    const tables = [...xml.matchAll(/<w:tbl>.*?<\/w:tbl>/gs)].map(([table]) => table)
    expect(tables.map((table) => [...table.matchAll(/<w:t(?: [^>]*)?>([^<]+)/g)].map(([, text]) => text))).toEqual([["Uno"], ["Dos"], ["Tres"]])
    expect(new Set(tables.map((table) => table.replace(/Uno|Dos|Tres/, "")))).toHaveLength(1)
    expect(tables[2]).toContain('w:rsidR="00A1"')
    expect(tables[2]).toContain('w:fill="D9E2F3"')
  })
})
