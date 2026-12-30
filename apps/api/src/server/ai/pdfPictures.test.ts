// @vitest-environment node
import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { dirname } from "node:path"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"
import { cropsOf, pageFacts, pageTotal, picturesOf, viewsWithin, visualPages, type VisualPage } from "./pdfPictures"

const HEAD = "page   num  type   width height color comp bpc  enc interp  object ID x-ppi y-ppi size ratio\n----\n"
const raster = (page: number, width: number, height: number, ppi: number, size: string, type = "image") => `   ${page}     0 ${type}    ${width}  ${height}  rgb     3   8  jpeg   no         ${page + 3}  0   ${ppi}   ${ppi}  ${size} 4.3%`
const paper = (pages: number, size = "595 x 842 pts (A4)", rot = 0) => Array.from({ length: pages }, (_, index) => `Page    ${index + 1} size: ${size}\nPage    ${index + 1} rot:   ${rot}`).join("\n")
const TEXT = "La asistencia mínima es del setenta por ciento de las actividades académicas."
const facts = (texts: string[], rows: string[]) => pageFacts(paper(texts.length), texts.join("\f"), HEAD + rows.join("\n"))
const seen = (texts: string[], rows: string[]) => visualPages(facts(texts, rows)).map(({ page }) => page)
const A4 = { width: 595, height: 842 }

function sizeOf(jpeg: Buffer): { width: number; height: number } | null {
  for (let at = 2; at < jpeg.length; at += 2 + jpeg.readUInt16BE(at + 2)) if (jpeg[at + 1] >= 0xc0 && jpeg[at + 1] <= 0xc2) return { width: jpeg.readUInt16BE(at + 7), height: jpeg.readUInt16BE(at + 5) }
  return null
}
const visual = (page: number, pixels: number, bytes = 100_000, ppi = 300): VisualPage => ({ page, size: A4, pixels, ppi, bytes })

describe("which pages of a PDF have to be seen", () => {
  it("are the ones without text, and the ones with text and a picture that matters", () => {
    expect(seen(["", TEXT, TEXT], [raster(1, 2400, 3200, 290, "968K"), raster(3, 1200, 900, 200, "210K")])).toEqual([1, 3])
  })

  it("are not the ones with only a logo, a letterhead repeated behind the text or the empty layers of a compressed scan", () => {
    expect(seen([TEXT, TEXT, TEXT], [1, 2, 3].map((page) => raster(page, 300, 121, 262, "6378B")))).toEqual([])
    expect(seen([TEXT, TEXT, TEXT], [1, 2, 3].map((page) => raster(page, 1557, 2203, 200, "87.2K")))).toEqual([])
    expect(seen([TEXT], [raster(1, 1243, 1754, 150, "1640B"), raster(1, 621, 877, 75, "3246B"), raster(1, 2485, 3508, 300, "7658B", "mask")])).toEqual([])
  })

  it("are all the pages of a scan, although every sheet has the same size", () => {
    expect(seen(["", "", "", ""], [1, 2, 3, 4].map((page) => raster(page, 1014, 1420, 123, "154K")))).toEqual([1, 2, 3, 4])
  })

  it("are a page drawn without text and, when the text cannot be used, all of them", () => {
    expect(seen(["", TEXT], [])).toEqual([1])
    expect(visualPages(facts([TEXT, TEXT], []), true).map(({ page }) => page)).toEqual([1, 2])
  })

  it("read the images written inline and the pages turned sideways", () => {
    const [page] = pageFacts(paper(1, "842 x 595 pts (A4)", 90), "", `${HEAD}   1     0 image    1200  1700  rgb     3   8  jpeg   no   [inline]     150   150  1.5M 4.3%`)
    expect(page.size).toEqual({ width: 595, height: 842 })
    expect(page.rasters).toEqual([expect.objectContaining({ pixels: 2_040_000, bytes: 1.5 * 1024 * 1024 })])
  })
})

describe("how a page is shown", () => {
  it("is whole, and also in parts when it has more detail than what the provider keeps of one picture", () => {
    expect(viewsWithin([visual(1, 1_400_000), visual(2, 3_900_000), visual(3, 6_000_000), visual(4, 7_700_000)]).map(({ tiles }) => tiles)).toEqual([0, 2, 4, 6])
  })

  it("has fewer parts the more pages there are, and the pages with more detail when they do not all fit", () => {
    const scan = (pages: number) => Array.from({ length: pages }, (_, index) => visual(index + 1, 8_700_000, index === pages - 1 ? 900_000 : 100_000))
    const pictures = (pages: number) => viewsWithin(scan(pages)).reduce((sum, { tiles }) => sum + 1 + tiles, 0)
    expect([4, 9, 16, 48].map(pictures)).toEqual([28, 45, 48, 48])
    expect(viewsWithin(scan(100))).toHaveLength(48)
    expect(viewsWithin(scan(100)).at(-1)).toMatchObject({ page: 100, tiles: 0 })
  })

  it("covers the whole page with parts that overlap, never beyond the detail the photo has", () => {
    const [overview, ...parts] = cropsOf({ size: A4, tiles: 6, ppi: 290 })
    const boxes = parts.map((args) => args.filter((_, index) => index % 2 === 1).map(Number))
    const [wide, tall] = [Math.round((595 * 290) / 72), Math.round((842 * 290) / 72)]

    expect(overview).toEqual(["-r", "132"])
    expect(boxes).toHaveLength(6)
    expect(new Set(boxes.map(([dpi]) => dpi))).toEqual(new Set([290]))
    expect([Math.min(...boxes.map(([, x]) => x)), Math.min(...boxes.map(([, , y]) => y))]).toEqual([0, 0])
    expect(Math.abs(Math.max(...boxes.map(([, x, , w]) => x + w)) - wide)).toBeLessThan(3)
    expect(Math.abs(Math.max(...boxes.map(([, , y, , h]) => y + h)) - tall)).toBeLessThan(3)
    expect(boxes[0][1] + boxes[0][3]).toBeGreaterThan(boxes[1][1])
    expect(boxes[0][2] + boxes[0][4]).toBeGreaterThan(boxes[2][2])
  })

  it("splits a page that lies on its side the other way", () => {
    const columns = (width: number, height: number) => new Set(cropsOf({ size: { width, height }, tiles: 6, ppi: 300 }).slice(1).map((args) => args[3])).size
    expect([columns(595, 842), columns(842, 595)]).toEqual([2, 3])
  })
})

describe("getting the pictures of a PDF", () => {
  it("asks for each page in order and leaves no file behind, also when the tool fails", async () => {
    const files: string[] = []
    const run = async (command: string, args: string[]) => {
      files.push(args.at(-1) === "-" ? args.at(-2)! : args.at(-1)!)
      if (command === "pdfinfo") return Buffer.from(paper(3))
      if (command === "pdftotext") return Buffer.from(["", TEXT, ""].join("\f"))
      if (command === "pdfimages") return Buffer.from(HEAD + [raster(1, 2400, 3200, 290, "968K"), raster(3, 1014, 1420, 123, "154K")].join("\n"))
      return Buffer.from(`${args[args.indexOf("-f") + 1]}:${args.includes("-x")}`)
    }

    const pages = await picturesOf(Buffer.from("%PDF"), {}, run)
    await expect(picturesOf(Buffer.from("%PDF"), {}, async (_command, args) => Promise.reject(new Error(String(files.push(args.at(-1)!)))))).rejects.toThrow()

    expect(pages.map(({ page, images }) => [page, images.map(String)])).toEqual([[1, ["1:false", ...Array.from({ length: 6 }, () => "1:true")]], [3, ["3:false"]]])
    expect(files.filter((file) => file.startsWith("/")).some((file) => existsSync(dirname(file)))).toBe(false)
  })

  const installed = (() => {
    try {
      execFileSync("pdftoppm", ["-v"], { stdio: "ignore" })
      return true
    } catch {
      return false
    }
  })()

  it.skipIf(!installed)("works with the real tool: a page of text is left alone and a drawn one becomes a JPEG", async () => {
    const pdf = await PDFDocument.create()
    pdf.addPage([595, 842]).drawText(TEXT.normalize("NFC"), { x: 40, y: 700, size: 12, font: await pdf.embedFont(StandardFonts.Helvetica) })
    pdf.addPage([595, 842]).drawRectangle({ x: 80, y: 200, width: 300, height: 400 })

    const pages = await picturesOf(Buffer.from(await pdf.save()))

    expect(pages.map(({ page, images }) => [page, images.length])).toEqual([[2, 1]])
    expect(pages[0].images[0].subarray(0, 3).toString("hex")).toBe("ffd8ff")
  })

  it.skipIf(!installed)("counts the pages and draws just the ones it is asked for, even if they are only text", async () => {
    const pdf = await PDFDocument.create()
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    for (let page = 0; page < 4; page++) pdf.addPage([595, 842]).drawText(TEXT.normalize("NFC"), { x: 40, y: 700, size: 12, font })
    const file = Buffer.from(await pdf.save())

    expect(await pageTotal(file)).toBe(4)
    expect(await picturesOf(file)).toEqual([])
    expect((await picturesOf(file, { only: [2, 4, 9] })).map(({ page, images }) => [page, images.length])).toEqual([[2, 1], [4, 1]])
  })

  it.skipIf(!installed)("shows a cropped page as it is seen, not the whole sheet behind it", async () => {
    const pdf = await PDFDocument.create()
    const page = pdf.addPage([800, 1000])
    page.setCropBox(200, 250, 400, 500)
    page.drawRectangle({ x: 250, y: 300, width: 200, height: 200 })

    const [{ images }] = await picturesOf(Buffer.from(await pdf.save()))

    expect(Math.abs(sizeOf(images[0])!.width - 1163)).toBeLessThan(4)
    expect(Math.abs(sizeOf(images[0])!.height - 1453)).toBeLessThan(4)
  })
})
