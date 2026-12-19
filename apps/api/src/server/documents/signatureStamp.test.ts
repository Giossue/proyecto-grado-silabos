import { PDFDocument } from "pdf-lib"
import { describe, expect, it } from "vitest"
import type { SignatureRecord } from "../syllabus/snapshotDocuments"
import { stampSignatures, verificationUrl } from "./signatureStamp"

async function basePdf(pages = 1): Promise<Buffer> {
  const document = await PDFDocument.create()
  for (let index = 0; index < pages; index += 1) document.addPage([595, 842])
  return Buffer.from(await document.save())
}

const signature = (role: string, code: string, signedAt = 1_800_000_000): SignatureRecord => ({
  code,
  role,
  name: "Ana",
  signedAt,
  certificateName: "ANA MARÍA PÉREZ",
  serial: "04F5",
  issuer: "CN=Entidad",
})

describe("stampSignatures", () => {
  it("añade una página con las firmas al final", async () => {
    const stamped = await stampSignatures(await basePdf(2), [signature("docente", "a".repeat(20)), signature("coordinacion", "b".repeat(20))], "http://localhost:3000")

    expect((await PDFDocument.load(stamped)).getPageCount()).toBe(3)
  })

  it("deja el PDF igual cuando ninguna firma tiene código", async () => {
    const pdf = await basePdf()
    const withoutCode: SignatureRecord = { ...signature("docente", ""), code: undefined }

    expect(await stampSignatures(pdf, [withoutCode], "http://localhost:3000")).toBe(pdf)
    expect(await stampSignatures(pdf, [], "http://localhost:3000")).toBe(pdf)
  })

  it("reparte las firmas en más páginas cuando no caben en una", async () => {
    const many = Array.from({ length: 12 }, (_, index) => signature("docente", String(index).padStart(20, "0"), 1_800_000_000 + index))
    const stamped = await stampSignatures(await basePdf(), many, "http://localhost:3000")

    expect((await PDFDocument.load(stamped)).getPageCount()).toBeGreaterThan(2)
  })

  it("no falla con caracteres que la letra del PDF no tiene", async () => {
    const odd: SignatureRecord = { ...signature("docente", "c".repeat(20)), certificateName: "李 ŁUKASZ" }

    expect((await PDFDocument.load(await stampSignatures(await basePdf(), [odd], "http://localhost:3000"))).getPageCount()).toBe(2)
  })
})

describe("verificationUrl", () => {
  it("une la dirección pública y el código sin barras repetidas", () => {
    expect(verificationUrl("https://silabos.ueb.edu.ec/", "abc")).toBe("https://silabos.ueb.edu.ec/verificar/firma/abc")
  })
})
