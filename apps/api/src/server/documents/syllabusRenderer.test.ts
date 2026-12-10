// @vitest-environment node
import { createHash } from "node:crypto"
import JSZip from "jszip"
import { describe, expect, it, vi } from "vitest"
import golden from "../configuration/__fixtures__/template-golden.json"
import type { PhpRecord } from "../configuration/phpValues"
import type { DocumentRenderInput } from "./docx/syllabusWordDocument"
import { renderSyllabusDocuments, validateBundle } from "./syllabusRenderer"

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

async function rendered(bytes: Buffer | null, snapshot: PhpRecord): Promise<{ xml: string; text: string; asked: string[] }> {
  const asked: string[] = []
  const bundle = await renderSyllabusDocuments(input(snapshot), async () => null, async () => PDF, bytes === null ? null : async ({ id }) => (asked.push(id), bytes))
  await validateBundle(bundle)
  const xml = await (await JSZip.loadAsync(bundle.docx.bytes)).file("word/document.xml")!.async("string")
  return { xml, text: xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, ""), asked }
}

const held = (bytes: Buffer): PhpRecord => ({ word_document: { id: ID, sha256: createHash("sha256").update(bytes).digest("hex") } })

describe("the document of a sent syllabus", () => {
  it("is the Word document of the template with the answers and the system data", async () => {
    const bytes = await template(`<w:p>${field("sistema:nombre_asignatura")}</w:p><w:p>${field("formulario:metodos")}</w:p><w:p>${field("formulario:sin_respuesta")}</w:p>`)
    const { text, asked } = await rendered(bytes, held(bytes))
    expect(text).toBe("Redes\nClase\nTaller\n")
    expect(asked).toEqual([ID])
  })

  it("is the previous one when it was sent without a Word document or when that one has no fields", async () => {
    const blank = await template("<w:p/>")
    const before = await rendered(null, {})
    expect(before.text).toContain("Clase")
    expect((await rendered(blank, {})).asked).toEqual([])
    const { xml, asked } = await rendered(blank, held(blank))
    expect([xml, asked]).toEqual([before.xml, [ID]])
  })

  it("fails, instead of printing another one, when the file is not the one that was sent", async () => {
    const bytes = await template(`<w:p>${field("formulario:metodos")}</w:p>`)
    const convert = vi.fn(async () => PDF)
    await expect(renderSyllabusDocuments(input({ word_document: { id: ID, sha256: "0".repeat(64) } }), async () => null, convert, async () => bytes)).rejects.toThrow("El documento de la plantilla no es el que se envió.")
    expect(convert).not.toHaveBeenCalled()
  })
})
