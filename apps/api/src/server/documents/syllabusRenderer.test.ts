// @vitest-environment node
import { createHash } from "node:crypto"
import JSZip from "jszip"
import { describe, expect, it, vi } from "vitest"
import golden from "../configuration/__fixtures__/template-golden.json"
import type { PhpRecord } from "../configuration/phpValues"
import { renderSyllabusDocuments, validateBundle, type DocumentBundle, type DocumentRenderInput } from "./syllabusRenderer"

const WORD = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`
const ID = "d0000000-0000-4000-8000-000000000001"
const PDF = Buffer.from("%PDF-1.7\nsílabo\n%%EOF\n")
const field = (clave: string) => `<w:sdt><w:sdtPr><w:tag w:val='{"clave":"${clave}"}'/></w:sdtPr><w:sdtContent><w:r><w:t>Campo</w:t></w:r></w:sdtContent></w:sdt>`
const says = (...content: PhpRecord[]): PhpRecord => ({ type: "doc", content })
const line = (value: string): PhpRecord => ({ type: "paragraph", content: value === "" ? [] : [{ type: "text", text: value }] })

async function template(content: string): Promise<Buffer> {
  const zip = new JSZip()
  zip.file("[Content_Types].xml", "<Types/>")
  zip.file("_rels/.rels", "<Relationships/>")
  zip.file("word/document.xml", `<w:document ${WORD}><w:body>${content}</w:body></w:document>`)
  return zip.generateAsync({ type: "nodebuffer" })
}

const input = (snapshot: PhpRecord): DocumentRenderInput => ({
  subject: "Redes",
  subjectCode: "SW-1",
  academicPeriod: "2026",
  revisionNumber: 1,
  revisionFingerprint: "x",
  generatedAt: "2026-12-10T10:00:00-05:00",
  locale: "es-EC",
  snapshot: {
    template_definition: golden.definition,
    template_variables: { nombre_asignatura: "Redes" },
    sections: [{ key: "uno", title: "Uno", orientation: "portrait", fields: [{ key: "metodos", label: "Métodos", value: says(line(""), line("Clase"), line("Taller"), line("")) }] }],
    ...snapshot,
  },
})

async function rendered(bytes: Buffer, snapshot: PhpRecord): Promise<{ xml: string; text: string; asked: string[]; converted: Buffer[]; bundle: DocumentBundle }> {
  const asked: string[] = []
  const converted: Buffer[] = []
  const bundle = await renderSyllabusDocuments(input(snapshot), async () => null, async (docx) => (converted.push(docx), PDF), async ({ id, sha256 }) => (asked.push(id), { bytes, sha256 }))
  await validateBundle(bundle)
  const xml = await (await JSZip.loadAsync(bundle.docx.bytes)).file("word/document.xml")!.async("string")
  return { xml, text: xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, ""), asked, converted, bundle }
}

const held = (bytes: Buffer): PhpRecord => ({ word_document: { id: ID, sha256: createHash("sha256").update(bytes).digest("hex") } })

describe("the document of a sent syllabus", () => {
  it("is the Word document of the template with the answers and the system data", async () => {
    const bytes = await template(`<w:p>${field("sistema:nombre_asignatura")}</w:p><w:p>${field("formulario:metodos")}</w:p><w:p>${field("formulario:sin_respuesta")}</w:p>`)
    const { text, asked, converted, bundle } = await rendered(bytes, held(bytes))
    expect(text).toBe("Redes\nClase\nTaller\n")
    expect(asked).toEqual([ID])
    expect(converted).toEqual([bundle.docx.bytes])
    expect(bundle.pdf).toEqual({ format: "pdf", mime: "application/pdf", extension: "pdf", bytes: PDF, reproducible: false })
  })

  it("builds the ones that wait after another one fails", async () => {
    const broken = Buffer.from("no es un documento")
    const bytes = await template(`<w:p>${field("sistema:nombre_asignatura")}</w:p>`)
    const [failed, ...waiting] = await Promise.allSettled([broken, bytes, bytes].map((word) => rendered(word, held(word))))
    expect(failed!.status).toBe("rejected")
    expect(waiting.map((result) => result.status === "fulfilled" && result.value.text)).toEqual(["Redes\n", "Redes\n"])
  })

  it("leaves out the table of a question that this syllabus does not show", async () => {
    const asked = (clave: string) => ({ clave, nombre: clave, tipo: "corta", obligatoria: true })
    const titled = (clave: string, text: string) => `<w:tbl><w:tblPr><w:tblCaption w:val='{"clave":"formulario:${clave}"}'/></w:tblPr><w:tr><w:tc><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`
    const bytes = await template(titled("metodos", "Con prácticas") + titled("otros", "Sin prácticas") + "<w:p/>")
    const form = { secciones: [{ clave: "uno", titulo: "Uno", preguntas: [asked("metodos"), asked("otros")] }] }
    expect((await rendered(bytes, { ...held(bytes), form })).text).toBe("Con prácticas\n")
    expect((await rendered(bytes, held(bytes))).text).toBe("Con prácticas\nSin prácticas\n")
  })

  it("marks with an X the option that the teacher chose, and none when the question is hidden", async () => {
    const form = { secciones: [{ clave: "uno", titulo: "Uno", preguntas: [{ clave: "becas", nombre: "Becas", tipo: "opciones", obligatoria: true, ajustes: { opciones: ["Sí", "N/A"] } }] }] }
    const bytes = await template(`<w:p>SÍ ${field("formulario:becas=Sí")}</w:p><w:tbl><w:tr><w:tc><w:p>NO ${field("formulario:becas=N/A")}</w:p></w:tc></w:tr></w:tbl><w:p/>`)
    const asked = { ...held(bytes), form, sections: [{ key: "uno", fields: [{ key: "becas", value: says(line("N/A")) }] }] }
    expect((await rendered(bytes, { ...asked, answers: { becas: "N/A" } })).text).toBe("SÍ \nNO X\n")
    expect((await rendered(bytes, { ...asked, answers: { becas: "Sí" } })).text).toBe("SÍ X\nNO \n")
    expect((await rendered(bytes, { ...held(bytes), form, answers: { becas: "Sí" } })).text).toBe("SÍ \nNO \n")
  })

  it("fills the tables drawn in the document with the answers of the form", async () => {
    const answer = (id: string): PhpRecord => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { id, kind: "texto", options: [], value: null } }] }] })
    const cuadricula = { type: "table", content: [{ type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [answer("autor"), answer("titulo")] }] }
    const form = { secciones: [{ clave: "bibliografia", titulo: "Bibliografía", preguntas: [{ clave: "basica", nombre: "Básica", tipo: "tabla", obligatoria: true, ajustes: { cuadricula } }] }] }
    const bytes = await template(`<w:tbl><w:tr><w:tc><w:p>${field("formulario:basica/titulo")}</w:p></w:tc><w:tc><w:p>${field("formulario:basica/autor")}</w:p></w:tc></w:tr></w:tbl><w:p/>`)
    const { text } = await rendered(bytes, { ...held(bytes), sections: [{ key: "bibliografia", fields: [{ key: "basica", value: says(line("")) }] }], form, answers: { basica: { fila: [{ autor: "Cervantes", titulo: "El Quijote" }, { autor: "Montalvo", titulo: "Siete tratados" }] } } })
    expect(text).toBe("El Quijote\nCervantes\nSiete tratados\nMontalvo\n")

    const hidden = await rendered(bytes, { ...held(bytes), form, answers: { basica: { fila: [{ autor: "Cervantes", titulo: "El Quijote" }] } } })
    expect(hidden.text).toBe("")
  })

  it("aligns the cells of a table drawn in the document as the grid of the sent form, before filling it", async () => {
    const fixed = { type: "tableHeader", attrs: { colspan: 1, rowspan: 1, textAlign: "center" }, content: [{ type: "paragraph", content: [{ type: "text", text: "Autor" }] }] }
    const answer = { type: "tableCell", attrs: { colspan: 1, rowspan: 1, textAlign: "right" }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "autor", kind: "texto", options: [], value: null } }] }] }
    const form = { secciones: [{ clave: "bibliografia", titulo: "Bibliografía", preguntas: [{ clave: "basica", nombre: "Básica", tipo: "tabla", obligatoria: true, ajustes: { cuadricula: { type: "table", content: [{ type: "tableRow", content: [fixed, answer] }] } } }] }] }
    const caption = `<w:tblPr><w:tblCaption w:val='{"clave":"formulario:basica"}'/></w:tblPr>`
    const bytes = await template(`<w:tbl>${caption}<w:tr><w:tc><w:p><w:pPr><w:jc w:val="both"/></w:pPr><w:r><w:t>Autor</w:t></w:r></w:p></w:tc><w:tc><w:p>${field("formulario:basica/autor")}</w:p></w:tc></w:tr></w:tbl><w:p/>`)

    const { xml, text } = await rendered(bytes, { ...held(bytes), sections: [{ key: "bibliografia", fields: [{ key: "basica", value: says(line("")) }] }], form, answers: { basica: { autor: "Cervantes" } } })

    expect(text).toBe("Autor\nCervantes\n")
    expect(xml).toMatch(/<w:pPr><w:jc w:val="center"\/><\/w:pPr><w:r><w:t>Autor<\/w:t>/)
    expect(xml).toMatch(/<w:jc w:val="right"\/><\/w:pPr><w:r>(?:<w:rPr\/>)?<w:t[^>]*>Cervantes<\/w:t>/)
  })

  it("is the document as it is when it has no fields", async () => {
    const bytes = await template("<w:p><w:r><w:t>Texto fijo</w:t></w:r></w:p>")
    const { xml, text, asked } = await rendered(bytes, held(bytes))
    expect(xml).toBe(await (await JSZip.loadAsync(bytes)).file("word/document.xml")!.async("string"))
    expect(text).toBe("Texto fijo\n")
    expect(asked).toEqual([ID])
  })

  it("does not print the answers of the fields that are no longer in the document", async () => {
    const bytes = await template(`<w:p>${field("formulario:metodos")}</w:p>`)
    const fields = [
      { key: "metodos", label: "Métodos", value: says(line("Clase")) },
      { key: "retirado", label: "Retirado", value: says(line("Respuesta retirada")) },
    ]
    expect((await rendered(bytes, { ...held(bytes), sections: [{ key: "uno", title: "Uno", orientation: "portrait", fields }] })).text).toBe("Clase\n")
  })

  it("fails, instead of printing another one, when it was sent without a Word document", async () => {
    const convert = vi.fn(async () => PDF)
    const templates = vi.fn(async ({ sha256 }: { sha256: string }) => ({ bytes: Buffer.alloc(0), sha256 }))
    await expect(renderSyllabusDocuments(input({}), async () => null, convert, templates)).rejects.toThrow(
      "La revisión se envió con el formato anterior, sin el documento de la plantilla, y su PDF ya no se puede generar.",
    )
    expect(templates).not.toHaveBeenCalled()
    expect(convert).not.toHaveBeenCalled()
  })

  it("fails, instead of printing plain text, without the service that converts it to PDF", async () => {
    const bytes = await template(`<w:p>${field("formulario:metodos")}</w:p>`)
    await expect(renderSyllabusDocuments(input(held(bytes)), async () => null, null, async ({ sha256 }) => ({ bytes, sha256 }))).rejects.toThrow("Falta configurar el servicio que convierte el documento a PDF.")
  })

  it("fails, instead of printing another one, when the file is not the one that was sent", async () => {
    const bytes = await template(`<w:p>${field("formulario:metodos")}</w:p>`)
    const convert = vi.fn(async () => PDF)
    await expect(renderSyllabusDocuments(input({ word_document: { id: ID, sha256: "0".repeat(64) } }), async () => null, convert, async ({ sha256 }) => ({ bytes, sha256 }))).rejects.toThrow("El documento de la plantilla no es el que se envió.")
    expect(convert).not.toHaveBeenCalled()
  })
})

describe("bundle validation like DocumentBundleValidator", () => {
  const bundle = (docx: Buffer, pdf: Buffer = PDF): DocumentBundle => ({
    docx: { format: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx", bytes: docx, reproducible: true },
    pdf: { format: "pdf", mime: "application/pdf", extension: "pdf", bytes: pdf, reproducible: false },
  })

  it("accepts a DOCX with a PDF", async () => {
    await expect(validateBundle(bundle(await template("<w:p/>")))).resolves.toBeUndefined()
  })

  it("rejects broken packages with Laravel's messages", async () => {
    await expect(validateBundle(bundle(Buffer.from("no")))).rejects.toThrow("El renderer no produjo un DOCX válido.")
    await expect(validateBundle(bundle(Buffer.from("PK"), Buffer.from("%PDF-1.7\n")))).rejects.toThrow("El renderer no produjo un PDF válido.")
    await expect(validateBundle(bundle(Buffer.from("PK roto")))).rejects.toThrow("El paquete DOCX no puede abrirse.")
    const partial = new JSZip()
    partial.file("word/document.xml", "<w:document/>")
    await expect(validateBundle(bundle(await partial.generateAsync({ type: "nodebuffer" })))).rejects.toThrow("El paquete DOCX está incompleto.")
    await expect(validateBundle(bundle(await template("<sin cerrar>")))).rejects.toThrow("El contenido principal del DOCX no es XML válido.")
  })
})
