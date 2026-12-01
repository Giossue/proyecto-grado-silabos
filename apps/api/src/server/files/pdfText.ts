import { execFile } from "node:child_process"
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

const run = promisify(execFile)

export const MIN_PAGE_LETTERS = 20
export const MAX_OCR_PAGES = 80
const COMMAND_SECONDS = 120
const OUTPUT_BYTES = 64 * 1024 * 1024

export type PdfPages = { pages: string[]; ocrPages: number[]; ocrFailed: number[] }

const letters = (text: string): number => (text.match(/\p{L}/gu) ?? []).length

async function command(file: string, args: string[]): Promise<string> {
  const { stdout } = await run(file, args, { timeout: COMMAND_SECONDS * 1000, maxBuffer: OUTPUT_BYTES, encoding: "utf8" })
  return stdout
}

async function ocrPage(pdfPath: string, directory: string, page: number): Promise<string> {
  const prefix = join(directory, `pagina-${page}`)
  await command("pdftoppm", ["-f", String(page), "-l", String(page), "-r", "300", "-gray", "-png", pdfPath, prefix])
  const image = (await readdir(directory)).find((name) => name.startsWith(`pagina-${page}`) && name.endsWith(".png"))
  if (image === undefined) return ""
  try {
    return await command("tesseract", [join(directory, image), "stdout", "-l", "spa", "--psm", "3"])
  } finally {
    await rm(join(directory, image), { force: true })
  }
}

/** Reads the text of every page; a page with almost no letters is read with OCR (Spanish), up to MAX_OCR_PAGES pages. */
export async function pdfPageTexts(pdf: Buffer): Promise<PdfPages> {
  const directory = await mkdtemp(join(tmpdir(), "silabos-pdf-"))
  try {
    const pdfPath = join(directory, "documento.pdf")
    await writeFile(pdfPath, pdf)
    const text = await command("pdftotext", ["-enc", "UTF-8", "-layout", pdfPath, "-"])
    const pages = text.split("\f")
    if (pages.length > 1 && pages.at(-1)!.trim() === "") pages.pop()
    const ocrPages: number[] = []
    const ocrFailed: number[] = []
    for (const [index, page] of pages.entries()) {
      if (letters(page) >= MIN_PAGE_LETTERS || ocrPages.length + ocrFailed.length >= MAX_OCR_PAGES) continue
      try {
        const read = await ocrPage(pdfPath, directory, index + 1)
        if (letters(read) > letters(page)) {
          pages[index] = read
          ocrPages.push(index + 1)
        }
      } catch {
        ocrFailed.push(index + 1)
      }
    }
    return { pages, ocrPages, ocrFailed }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
