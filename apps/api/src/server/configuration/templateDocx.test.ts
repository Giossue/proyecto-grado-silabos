// @vitest-environment node
import JSZip from "jszip"
import { describe, expect, it } from "vitest"
import { HttpFailure } from "../http/failures"
import { assertNoLinkedContent, docxFields, inSpanishOfSpain, withFieldsShown, withNotices, withoutFields, withoutIconRoom, withoutNotices } from "./templateDocx"

const WORD = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`
const attribute = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

function field(alias: string | null, tag: unknown): string {
  const aliasXml = alias === null ? "" : `<w:alias w:val="${attribute(alias)}"/>`
  const tagXml = tag === undefined ? "" : `<w:tag w:val="${attribute(typeof tag === "string" ? tag : JSON.stringify(tag))}"/>`
  return `<w:sdt><w:sdtPr>${aliasXml}${tagXml}</w:sdtPr><w:sdtContent><w:r><w:t>${alias ?? ""}</w:t></w:r></w:sdtContent></w:sdt>`
}

const body = (...fields: string[]) => `<?xml version="1.0" encoding="UTF-8"?><w:document ${WORD}><w:body><w:p>${fields.join("")}</w:p></w:body></w:document>`
const header = (...fields: string[]) => `<?xml version="1.0" encoding="UTF-8"?><w:hdr ${WORD}><w:p>${fields.join("")}</w:p></w:hdr>`
const footer = (...fields: string[]) => `<?xml version="1.0" encoding="UTF-8"?><w:ftr ${WORD}><w:p>${fields.join("")}</w:p></w:ftr>`

async function docx(parts: Record<string, string>): Promise<Buffer> {
  const zip = new JSZip()
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`)
  for (const [name, content] of Object.entries(parts)) zip.file(name, content)
  return zip.generateAsync({ type: "nodebuffer" })
}

async function rejection(bytes: Uint8Array): Promise<{ status: number; body: unknown }> {
  const error = await docxFields(bytes).catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(HttpFailure)
  const response = (error as HttpFailure).response
  return { status: response.status, body: await response.json() }
}

const NOT_A_DOCX = {
  status: 422,
  body: { message: "El documento debe ser un archivo de Word (.docx).", errors: { documento: ["El documento debe ser un archivo de Word (.docx)."] } },
}

describe("docxFields", () => {
  it("reads the fields of the body, the headers and the footers, in that order and once each", async () => {
    const bytes = await docx({
      "word/document.xml": body(field("Descripción", { clave: "formulario:descripcion" }), field("Carrera", { clave: "sistema:nombre_carrera" }), field("Descripción otra vez", { clave: "formulario:descripcion" })),
      "word/footer1.xml": footer(field("Docente", { clave: "sistema:nombre_docente" })),
      "word/header2.xml": header(field("Periodo", { clave: "sistema:periodo" })),
      "word/header1.xml": header(field("Facultad", { clave: "sistema:nombre_facultad" })),
    })

    expect(await docxFields(bytes)).toEqual([
      { clave: "descripcion", origen: "formulario", alias: "Descripción" },
      { clave: "nombre_carrera", origen: "sistema", alias: "Carrera" },
      { clave: "nombre_facultad", origen: "sistema", alias: "Facultad" },
      { clave: "periodo", origen: "sistema", alias: "Periodo" },
      { clave: "nombre_docente", origen: "sistema", alias: "Docente" },
    ])
  })

  it("ignores content controls whose tag has no clave and names a field without alias by its clave", async () => {
    const bytes = await docx({
      "word/document.xml": body(
        field("Sin etiqueta", undefined),
        field("Etiqueta de texto", "texto suelto"),
        field("Otra etiqueta", { otra: "cosa" }),
        field("Clave vacía", { clave: "  " }),
        field("Clave numérica", { clave: 7 }),
        field(null, { clave: "formulario:objetivo", id: "a1" }),
      ),
    })

    expect(await docxFields(bytes)).toEqual([{ clave: "objetivo", origen: "formulario", alias: "formulario:objetivo" }])
  })

  it("rejects bytes that are not a zip, a zip without word/document.xml, and a broken document.xml", async () => {
    expect(await rejection(Buffer.from("no soy un docx"))).toEqual(NOT_A_DOCX)
    expect(await rejection(await docx({ "word/otro.xml": body() }))).toEqual(NOT_A_DOCX)
    expect(await rejection(await docx({ "word/document.xml": "<w:document" }))).toEqual(NOT_A_DOCX)
  })
})

describe("assertNoLinkedContent", () => {
  const relations = (type: string, mode: string) =>
    docx({ "word/document.xml": body(), "word/_rels/document.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="x"${mode}/></Relationships>` })

  it("rejects images and objects linked from elsewhere and keeps links and embedded images", async () => {
    for (const type of ["image", "oleObject", "frame", "subDocument"]) await expect(assertNoLinkedContent(await relations(type, ' TargetMode="External"'))).rejects.toBeInstanceOf(HttpFailure)
    await expect(assertNoLinkedContent(await relations("hyperlink", ' TargetMode="External"'))).resolves.toBeUndefined()
    await expect(assertNoLinkedContent(await relations("image", ""))).resolves.toBeUndefined()
  })
})

describe("inSpanishOfSpain", () => {
  const languages = (...values: string[]) => `<?xml version="1.0" encoding="UTF-8"?><w:styles ${WORD}>${values.map((value) => `<w:lang w:val="${value}" w:eastAsia="zh-CN" w:bidi="ar-SA"/>`).join("")}</w:styles>`

  it("turns every other Spanish into the one of Spain and leaves the other languages and the text as they were", async () => {
    const bytes = await docx({
      "word/document.xml": body(`<w:r><w:rPr><w:lang w:val="es-MX"/></w:rPr><w:t>es-EC</w:t></w:r>`),
      "word/styles.xml": languages("es-EC", "es-ES", "es-ES_tradnl", "es", "est", "en-US"),
      "word/media/es-EC.bin": "es-EC",
    })

    const zip = await JSZip.loadAsync(await inSpanishOfSpain(bytes))

    expect(await zip.file("word/document.xml")?.async("string")).toBe(body(`<w:r><w:rPr><w:lang w:val="es-ES"/></w:rPr><w:t>es-EC</w:t></w:r>`))
    expect(await zip.file("word/styles.xml")?.async("string")).toBe(languages("es-ES", "es-ES", "es-ES", "es-ES", "est", "en-US"))
    expect(await zip.file("word/media/es-EC.bin")?.async("string")).toBe("es-EC")
  })

  it("returns the same bytes when there is nothing to change", async () => {
    const bytes = await docx({ "word/document.xml": body(), "word/styles.xml": languages("es-ES", "en-US") })

    expect(await inSpanishOfSpain(bytes)).toBe(bytes)
  })

  it("returns the same bytes when they are not a Word document", async () => {
    const bytes = Buffer.from("documento anterior")

    expect(await inSpanishOfSpain(bytes)).toBe(bytes)
  })
})

describe("withFieldsShown", () => {
  const room = "\u00a0".repeat(4)
  const look = `<w:rPr><w:b/></w:rPr>`
  const control = (clave: string, ...runs: string[]) => `<w:sdt><w:sdtPr><w:alias w:val="Campo"/><w:tag w:val="${attribute(JSON.stringify({ clave }))}"/></w:sdtPr><w:sdtContent>${runs.map((value) => `<w:r>${look}<w:t>${value}</w:t></w:r>`).join("")}</w:sdtContent></w:sdt>`

  it("shows an X in the fields that mark an option and leaves room for the icon of the others, with their look", async () => {
    const bytes = await docx({
      "word/document.xml": body(control("formulario:becas=Sí", "Becas: ", "X en «Sí»").replace("<w:sdtContent>", "<w:sdtContent><w:r><w:rPr/></w:r>"), control("formulario:becas", "Becas")),
      "word/footer1.xml": footer(control("sistema:marca_unidad_basica", "Marca de unidad básica"), control("sistema:nombre_docente", "Nombre")),
    })

    const zip = await JSZip.loadAsync(await withFieldsShown(bytes))

    expect(await zip.file("word/document.xml")?.async("string")).toBe(body(control("formulario:becas=Sí", "X"), control("formulario:becas", `${room}Becas`)))
    expect(await zip.file("word/footer1.xml")?.async("string")).toBe(footer(control("sistema:marca_unidad_basica", "X"), control("sistema:nombre_docente", `${room}Nombre`)))
  })

  it("takes away the room of the icons, which hides the fields in the PDF, and leaves the rest of the space", async () => {
    const bytes = await docx({ "word/document.xml": body(`<w:r><w:t>${room}</w:t></w:r>`, control("formulario:becas", `${room}Becas`), control("formulario:becas=Sí", "X")) })
    const zip = await JSZip.loadAsync(await withoutIconRoom(bytes))
    expect(await zip.file("word/document.xml")?.async("string")).toBe(body(`<w:r><w:t>${room}</w:t></w:r>`, control("formulario:becas", "Becas"), control("formulario:becas=Sí", "X")))
  })

  it("marks the repeated and the calculated fields with their sign, and takes it away before saving", async () => {
    const kinds = new Map<string, "repite" | "suma">([["t/fila", "repite"], ["t/total", "suma"]])
    const bytes = await docx({ "word/document.xml": body(control("formulario:t/fila", "Contenidos"), control("formulario:t/total", "Suma"), control("formulario:t/otro", "Otro"), control("sistema:t/fila", "Dato")) })
    const shown = await withFieldsShown(bytes, new Map(), kinds)
    const zip = await JSZip.loadAsync(shown)

    expect(await zip.file("word/document.xml")?.async("string")).toBe(body(control("formulario:t/fila", `${room}↻ Contenidos`), control("formulario:t/total", `${room}Σ Suma`), control("formulario:t/otro", `${room}Otro`), control("sistema:t/fila", `${room}Dato`)))
    expect(await withFieldsShown(shown, new Map(), kinds)).toBe(shown)
    const saved = await JSZip.loadAsync(await withoutIconRoom(shown))
    expect(await saved.file("word/document.xml")?.async("string")).toBe(body(control("formulario:t/fila", "Contenidos"), control("formulario:t/total", "Suma"), control("formulario:t/otro", "Otro"), control("sistema:t/fila", "Dato")))
  })

  it("returns the same bytes when there is nothing to change or they are not a Word document", async () => {
    const bytes = await docx({ "word/document.xml": body(control("formulario:becas=Sí", "X"), control("formulario:becas", `${room}Becas`), control("sin_origen", "Otro")) })
    expect(await withFieldsShown(bytes)).toBe(bytes)
    const other = Buffer.from("documento anterior")
    expect(await withFieldsShown(other)).toBe(other)
  })
})

describe("withoutFields", () => {
  const control = (clave: string, value: string) => `<w:sdt><w:sdtPr><w:tag w:val="${attribute(JSON.stringify({ clave }))}"/></w:sdtPr><w:sdtContent><w:r><w:t>${value}</w:t></w:r></w:sdtContent></w:sdt>`
  const picture = `<w:r><w:drawing/></w:r>`
  const logo = `<w:sdt><w:sdtPr><w:tag w:val="${attribute(JSON.stringify({ clave: "sistema:logo_facultad" }))}"/></w:sdtPr><w:sdtContent>${picture}</w:sdtContent></w:sdt>`

  it("empties the text and the pictures of every field and leaves the rest of the document as it is", async () => {
    const fixed = `<w:r><w:t>Carrera:</w:t></w:r>`
    const bytes = await docx({
      "word/document.xml": body(fixed, control("formulario:becas", "Becas"), control("formulario:becas=Sí", "X"), logo, control("sin_origen", "Otro")),
      "word/header1.xml": header(control("sistema:nombre_docente", "Nombre")),
    })

    const zip = await JSZip.loadAsync(await withoutFields(bytes))

    const document = await zip.file("word/document.xml")!.async("string")
    expect(document).not.toMatch(/Becas|<w:drawing>|>X</)
    expect(document).toContain(fixed)
    expect(document).toContain("Otro")
    expect(await zip.file("word/header1.xml")!.async("string")).not.toContain("Nombre")
  })

  it("returns the same bytes when there are no fields to empty", async () => {
    const bytes = await docx({ "word/document.xml": body(`<w:r><w:t>Texto</w:t></w:r>`) })
    expect(await withoutFields(bytes)).toBe(bytes)
  })
})

describe("withNotices", () => {
  const text = (value: string) => `<w:p><w:r><w:rPr><w:rFonts w:ascii="Times New Roman"/></w:rPr><w:t>${value}</w:t></w:r></w:p>`
  const table = (caption: string | null, content: string) => `<w:tbl>${caption === null ? "" : `<w:tblPr><w:tblCaption w:val="${attribute(JSON.stringify({ clave: caption }))}"/></w:tblPr>`}<w:tr><w:tc>${content}</w:tc></w:tr></w:tbl>`
  const page = (...blocks: string[]) => `<?xml version="1.0" encoding="UTF-8"?><w:document ${WORD}><w:body>${blocks.join("")}</w:body></w:document>`
  const blocks = [text("8. Evaluación"), table("formulario:con", text("2.5")), text("y"), table(null, `<w:p>${field("Nota", { clave: "formulario:sin/nota" })}</w:p>`), table("formulario:otra", text("A"))]
  const notices = new Map([
    ["con", { before: [{ clave: "sistema:aviso:con", texto: "Si hay horas" }], after: [] }],
    ["sin", { before: [{ clave: "sistema:aviso:sin", texto: "Si no hay horas" }], after: [] }],
  ])
  const written = async (bytes: Buffer) => (await (await JSZip.loadAsync(bytes)).file("word/document.xml")!.async("string")) ?? ""
  const order = (xml: string) => [...xml.matchAll(/<w:t>([^<]*)<\/w:t>/g)].map(([, value]) => value)

  it("says above each table when it comes out, and takes it away before saving", async () => {
    const bytes = await docx({ "word/document.xml": page(...blocks) })
    const noted = await withNotices(bytes, notices)

    expect(order(await written(noted))).toEqual(["8. Evaluación", "Si hay horas", "2.5", "y", "Si no hay horas", "Nota", "A"])
    expect((await docxFields(noted)).map(({ origen, clave }) => `${origen}:${clave}`)).toContain("sistema:aviso:con")
    expect(await written(noted)).toContain('<w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="18"/></w:rPr><w:t>Si hay horas</w:t>')
    expect(await written(await withoutNotices(noted))).toBe(page(...blocks))
  })

  it("closes a block with a notice after the table and takes both away before saving", async () => {
    const bytes = await docx({ "word/document.xml": page(...blocks) })
    const closed = new Map([["con", { before: [{ clave: "sistema:aviso:con", texto: "Si hay horas" }], after: [{ clave: "sistema:aviso:fin:con", texto: "Fin del bloque: Si hay horas" }] }]])
    const noted = await withNotices(bytes, closed)

    expect(order(await written(noted))).toEqual(["8. Evaluación", "Si hay horas", "2.5", "Fin del bloque: Si hay horas", "y", "Nota", "A"])
    expect(await written(await withoutNotices(noted))).toBe(page(...blocks))
  })

  it("keeps what was written next to a notice", async () => {
    const noted = await written(await withNotices(await docx({ "word/document.xml": page(...blocks) }), notices))
    const bytes = await docx({ "word/document.xml": noted.replace("</w:sdt></w:p>", "</w:sdt><w:r><w:t>Escrito</w:t></w:r></w:p>") })

    expect(order(await written(await withoutNotices(bytes)))).toEqual(["8. Evaluación", "Escrito", "2.5", "y", "Nota", "A"])
  })

  it("leaves the same bytes without notices", async () => {
    const bytes = await docx({ "word/document.xml": page(...blocks) })
    expect(await withNotices(bytes, new Map())).toBe(bytes)
    expect(await withoutNotices(bytes)).toBe(bytes)
  })
})
