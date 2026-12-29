// @vitest-environment node
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { PDFDocument } from "pdf-lib"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { pdfOpens, type PdfInfo } from "./supportDocumentPdf"

const PDF = Buffer.from("%PDF-1.7")
const failed = (fields: object) => async () => Promise.reject(Object.assign(new Error("pdfinfo"), fields))

describe("pdfOpens", () => {
  beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => undefined))
  afterEach(() => void vi.restoreAllMocks())

  it("reads a private copy of the file and deletes it afterwards", async () => {
    const files: string[] = []
    const info: PdfInfo = async (file) => {
      files.push(file)
      expect(readFileSync(file).equals(PDF)).toBe(true)
      return "Producer: x\nPages:           3\n"
    }
    expect(await pdfOpens(PDF, info)).toBe(true)
    expect(existsSync(path.dirname(files[0]!))).toBe(false)
  })

  it.each([
    ["the reader cannot rebuild it", failed({ code: 1, stderr: "Syntax Error: Couldn't read xref table" })],
    ["no page is left", async () => "Pages:           0\n"],
  ])("refuses it when %s", async (_case, info) => {
    expect(await pdfOpens(PDF, info)).toBe(false)
  })

  it("accepts one that asks for a password to open: it is not damaged", async () => {
    expect(await pdfOpens(PDF, failed({ code: 1, stderr: "Command Line Error: Incorrect password\n" }))).toBe(true)
  })

  it.each([
    ["the reader is not installed", { code: "ENOENT" }],
    ["the reader takes too long", { code: null, killed: true }],
  ])("does not block the upload when %s", async (_case, fields) => {
    expect(await pdfOpens(PDF, failed(fields))).toBe(true)
    expect(console.warn).toHaveBeenCalledOnce()
  })

  it.skipIf(spawnSync("pdfinfo", ["-v"]).error !== undefined)("tells cut files from unusual ones with the real reader", async () => {
    const whole = readFileSync(path.join(__dirname, "..", "files", "__fixtures__", "files", "texto-y-escaneo.pdf"))
    const plain = await PDFDocument.create()
    plain.addPage()
    expect(await pdfOpens(whole)).toBe(true)
    expect(await pdfOpens(Buffer.from(await plain.save()))).toBe(true)
    expect(await pdfOpens(Buffer.concat([whole, Buffer.from("\nsobra ".repeat(500))]))).toBe(true)
    expect(await pdfOpens(whole.subarray(0, whole.length / 2))).toBe(false)
    expect(await pdfOpens(Buffer.concat([whole.subarray(0, whole.length / 2), Buffer.alloc(whole.length / 2)]))).toBe(false)
    expect(await pdfOpens(Buffer.from("%PDF-1.7\n%%EOF"))).toBe(false)
  })
})
