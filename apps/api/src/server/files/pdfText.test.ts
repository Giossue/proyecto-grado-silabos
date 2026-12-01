// @vitest-environment node
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { pdfPageTexts } from "./pdfText"

const fixture = (name: string) => readFileSync(path.join(__dirname, "__fixtures__", "files", name))
const available = (command: string, args: string[]): string | null => {
  try {
    return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
  } catch {
    return null
  }
}
const hasPoppler = available("pdftotext", ["-v"]) !== null || available("pdfinfo", ["-v"]) !== null
const hasSpanishOcr = (available("tesseract", ["--list-langs"]) ?? "").split("\n").includes("spa")

describe("reading the text of a PDF", () => {
  it.skipIf(!hasPoppler)("fails on a file that is not a PDF and leaves no temporary files", async () => {
    const { readdirSync } = await import("node:fs")
    const { tmpdir } = await import("node:os")
    const before = readdirSync(tmpdir()).filter((name) => name.startsWith("silabos-pdf-")).length

    await expect(pdfPageTexts(Buffer.from("esto no es un PDF"))).rejects.toThrow(/pdftotext/)
    expect(readdirSync(tmpdir()).filter((name) => name.startsWith("silabos-pdf-"))).toHaveLength(before)
  })

  it.skipIf(!hasPoppler)("returns the text of each page and marks the scanned page it could not read without OCR", async () => {
    const read = await pdfPageTexts(fixture("texto-y-escaneo.pdf"))

    expect(read.pages).toHaveLength(2)
    expect(read.pages[0]).toContain("El examen final pesa el treinta por ciento de la nota.")
    if (hasSpanishOcr) {
      expect(read.ocrPages).toEqual([2])
      expect(read.pages[1]).toMatch(/aprendizaje basado en proyectos/u)
    } else {
      expect(read.ocrPages).toEqual([])
      expect(read.pages[1].trim()).toBe("")
    }
  })
})
