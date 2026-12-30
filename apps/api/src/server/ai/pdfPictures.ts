import { execFile } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { inBatches } from "../shared/batches"

export type PageSize = { width: number; height: number }
export type Raster = { page: number; pixels: number; ppi: number; bytes: number; area: number; name: string }
export type PageFacts = { page: number; size: PageSize; letters: number; rasters: Raster[] }
export type VisualPage = { page: number; size: PageSize; pixels: number; ppi: number; bytes: number }
export type PageView = VisualPage & { tiles: number }
export type PagePictures = { page: number; images: Buffer[] }
export type Tool = (command: string, args: string[]) => Promise<Buffer>

export const PICTURES_PER_DOCUMENT = 48
export const VIEW_PIXELS = 1300 * 1300

const POINTS_PER_INCH = 72
const TOOL_MS = 30_000
const TOOL_BYTES = 32 * 1024 * 1024
const AT_ONCE = 3
const REPEATED_PAGES = 3
const TEXT_LETTERS = 40
const EMPTY_LETTERS = 10
const PICTURE_AREA = 0.1
const PICTURE_BYTES = 10 * 1024
const DETAIL_BYTES_PER_PIXEL = 0.003
const OVERLAP = 0.12
const JPEG = ["-jpeg", "-jpegopt", "quality=85", "-cropbox"]
const TILE_STEPS = [
  { tiles: 6, from: 4.5 },
  { tiles: 4, from: 3.2 },
  { tiles: 2, from: 1.6 },
] as const
const GRIDS: Record<number, [short: number, long: number]> = { 2: [1, 2], 4: [2, 2], 6: [2, 3] }
const UNITS: Record<string, number> = { B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 }

const tool: Tool = (command, args) =>
  new Promise((resolve, reject) => execFile(command, args, { encoding: "buffer", maxBuffer: TOOL_BYTES, timeout: TOOL_MS }, (error, stdout) => (error === null ? resolve(stdout) : reject(error))))

export function pageSizes(info: string): PageSize[] {
  const turned = new Set([...info.matchAll(/^Page\s+(\d+) rot:\s+(?:90|270)\s*$/gm)].map(([, page]) => Number(page)))
  return [...info.matchAll(/^Page\s+(\d+) size:\s+([\d.]+) x ([\d.]+) pts/gm)].map(([, page, width, height]) =>
    turned.has(Number(page)) ? { width: Number(height), height: Number(width) } : { width: Number(width), height: Number(height) },
  )
}

function bytesOf(size: string): number {
  const [, amount, unit] = /^([\d.]+)([BKMG])$/.exec(size) ?? []
  return amount === undefined ? 0 : Number(amount) * UNITS[unit]
}

export function rastersOf(list: string, sizes: PageSize[]): Raster[] {
  return list.split("\n").flatMap((line): Raster[] => {
    const cells = line.trim().split(/\s+/)
    if (cells[2] !== "image" || cells.length < 15) return []
    const [page, width, height] = [cells[0], cells[3], cells[4]].map(Number)
    const [xPpi, yPpi, size] = cells.slice(-4)
    const paper = sizes[page - 1]
    const inches = (width / Number(xPpi)) * (height / Number(yPpi))
    if (paper === undefined || !Number.isFinite(inches)) return []
    return [{ page, pixels: width * height, ppi: Math.max(Number(xPpi), Number(yPpi)), bytes: bytesOf(size), area: (inches * POINTS_PER_INCH ** 2) / (paper.width * paper.height), name: `${width}x${height}:${size}` }]
  })
}

export function pageFacts(info: string, text: string, list: string): PageFacts[] {
  const sizes = pageSizes(info)
  const texts = text.split("\f")
  const rasters = Map.groupBy(rastersOf(list, sizes), ({ page }) => page)
  return sizes.map((size, index) => ({ page: index + 1, size, letters: (texts[index] ?? "").match(/[\p{L}\p{N}]/gu)?.length ?? 0, rasters: rasters.get(index + 1) ?? [] }))
}

export function visualPages(pages: PageFacts[], every = false): VisualPage[] {
  const seen = new Map<string, Set<number>>()
  for (const { page, rasters } of pages) for (const { name } of rasters) seen.set(name, (seen.get(name) ?? new Set()).add(page))
  return pages.flatMap(({ page, size, letters, rasters }) => {
    const pictures = rasters.filter(
      ({ area, bytes, pixels, name }) => area >= PICTURE_AREA && bytes >= PICTURE_BYTES && bytes / pixels >= DETAIL_BYTES_PER_PIXEL && (letters < TEXT_LETTERS || seen.get(name)!.size < REPEATED_PAGES),
    )
    if (!every && pictures.length === 0 && letters >= EMPTY_LETTERS) return []
    const largest = pictures.toSorted((left, right) => right.pixels - left.pixels)[0]
    return [{ page, size, pixels: largest?.pixels ?? 0, ppi: largest?.ppi ?? 0, bytes: pictures.reduce((sum, { bytes }) => sum + bytes, 0) }]
  })
}

const wantedTiles = (pixels: number): number => TILE_STEPS.find(({ from }) => pixels / VIEW_PIXELS >= from)?.tiles ?? 0

export function viewsWithin(pages: VisualPage[], budget = PICTURES_PER_DOCUMENT): PageView[] {
  const kept = pages.length <= budget ? pages : pages.toSorted((left, right) => right.bytes - left.bytes || left.page - right.page).slice(0, budget).sort((left, right) => left.page - right.page)
  for (const most of [6, 4, 2, 0]) {
    const views = kept.map((page) => ({ ...page, tiles: Math.min(most, wantedTiles(page.pixels)) }))
    if (views.reduce((sum, { tiles }) => sum + 1 + tiles, 0) <= budget) return views
  }
  return kept.map((page) => ({ ...page, tiles: 0 }))
}

export function cropsOf({ size, tiles, ppi }: Pick<PageView, "size" | "tiles" | "ppi">): string[][] {
  const whole = POINTS_PER_INCH * Math.sqrt(VIEW_PIXELS / (size.width * size.height))
  const overview = ["-r", String(Math.round(whole))]
  if (tiles === 0) return [overview]
  const dpi = Math.round(Math.max(whole, Math.min(whole * Math.sqrt(tiles), ppi)))
  const [short, long] = GRIDS[tiles]
  const [columns, rows] = size.width > size.height ? [long, short] : [short, long]
  const [width, height] = [(size.width * dpi) / POINTS_PER_INCH, (size.height * dpi) / POINTS_PER_INCH]
  const side = (total: number, parts: number) => (total * (1 + (parts - 1) * OVERLAP)) / parts
  const [w, h] = [side(width, columns), side(height, rows)]
  const start = (index: number, total: number, length: number, parts: number) => (parts === 1 ? 0 : (index * (total - length)) / (parts - 1))
  const boxes = Array.from({ length: rows * columns }, (_, index) => [start(index % columns, width, w, columns), start(Math.floor(index / columns), height, h, rows), w, h].map(Math.round))
  return [overview, ...boxes.map(([x, y, boxWidth, boxHeight]) => ["-r", String(dpi), "-x", String(x), "-y", String(y), "-W", String(boxWidth), "-H", String(boxHeight)])]
}

async function withFile<T>(pdf: Buffer, work: (file: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), "documento-"))
  try {
    const file = join(folder, "documento.pdf")
    await writeFile(file, pdf, { mode: 0o600 })
    return await work(file)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

export const pageTotal = (pdf: Buffer, run: Tool = tool): Promise<number> => withFile(pdf, async (file) => pageSizes((await run("pdfinfo", ["-f", "1", "-l", "-1", file])).toString("utf8")).length)

export function picturesOf(pdf: Buffer, { every = false, only }: { every?: boolean; only?: number[] } = {}, run: Tool = tool): Promise<PagePictures[]> {
  return withFile(pdf, async (file) => {
    const [info, text, list] = await Promise.all([run("pdfinfo", ["-f", "1", "-l", "-1", file]), run("pdftotext", ["-enc", "UTF-8", file, "-"]), run("pdfimages", ["-list", file])])
    const wanted = visualPages(pageFacts(info.toString("utf8"), text.toString("utf8"), list.toString("utf8")), every || only !== undefined)
    const views = viewsWithin(only === undefined ? wanted : wanted.filter(({ page }) => only.includes(page)))
    const crops = views.flatMap((view) => cropsOf(view).map((crop) => ({ page: view.page, crop })))
    const images = await inBatches(crops, AT_ONCE, ({ page, crop }) => run("pdftoppm", [...JPEG, ...crop, "-f", String(page), "-l", String(page), "-singlefile", file]))
    return views.map(({ page }) => ({ page, images: images.filter((_, index) => crops[index].page === page) }))
  })
}
