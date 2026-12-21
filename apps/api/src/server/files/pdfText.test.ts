// @vitest-environment node
import { readFileSync } from "node:fs"
import { createServer, type IncomingMessage, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { MAX_OCR_PAGES, pdfPageTexts, pdfReaderSettings, withStrippedLines } from "./pdfText"

const fixture = (name: string) => readFileSync(path.join(__dirname, "__fixtures__", "files", name))

type FakeOcr = { url: string; requests: { type: string; size: number; language: string | null }[]; close: () => Promise<void> }

const body = (request: IncomingMessage): Promise<Buffer> =>
  new Promise((resolve) => {
    const chunks: Buffer[] = []
    request.on("data", (chunk: Buffer) => chunks.push(chunk))
    request.on("end", () => resolve(Buffer.concat(chunks)))
  })

/** A server with the API LiteParse expects from an OCR service (`POST /ocr`, an image in `file`, lines with their box). */
async function fakeOcr(answer: (request: number) => { status: number; json: unknown }, health = 200): Promise<FakeOcr> {
  const requests: FakeOcr["requests"] = []
  const server: Server = createServer(async (request, response) => {
    if (request.url === "/health") {
      response.writeHead(health, { "content-type": "application/json" })
      response.end(JSON.stringify({ status: health === 200 ? "healthy" : "down" }))
      return
    }
    const content = await body(request)
    if (request.url !== "/ocr" || request.method !== "POST") {
      response.writeHead(404)
      response.end()
      return
    }
    const text = content.toString("latin1")
    requests.push({ type: request.headers["content-type"]?.split(";")[0] ?? "", size: content.length, language: /name="language"\r\n\r\n([^\r]*)/.exec(text)?.[1] ?? null })
    const { status, json } = answer(requests.length)
    response.writeHead(status, { "content-type": "application/json" })
    response.end(JSON.stringify(json))
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests, close: () => new Promise((resolve) => server.close(() => resolve())) }
}

/** A PDF of `count` pages with nothing on them: every page is one that needs OCR. */
function blankPdf(count: number): Buffer {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${Array.from({ length: count }, (_, index) => `${3 + index} 0 R`).join(" ")}] /Count ${count} >>`]
  for (let index = 0; index < count; index++) objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>")
  let out = "%PDF-1.4\n"
  const offsets = objects.map((body, index) => {
    const at = out.length
    out += `${index + 1} 0 obj\n${body}\nendobj\n`
    return at
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, "latin1")
}

const line = (text: string, y: number) => ({ text, bbox: [100, y, 900, y + 40], confidence: 0.97 })

let open: FakeOcr | null = null
afterEach(async () => {
  await open?.close()
  open = null
})

describe("reading the text of a PDF", () => {
  it("fails on a file that is not a PDF", async () => {
    await expect(pdfPageTexts(Buffer.from("esto no es un PDF"), { ocrServerUrl: "" })).rejects.toThrow()
  })

  it("trims the closing slash of the OCR service address, and has no OCR without one", () => {
    expect(pdfReaderSettings({ OCR_SERVER_URL: "http://silabos-ocr:8829/" })).toEqual({ ocrServerUrl: "http://silabos-ocr:8829" })
    expect(pdfReaderSettings({})).toEqual({ ocrServerUrl: "" })
  })

  it("without an OCR service returns the text of each page and leaves the scanned page empty", async () => {
    const read = await pdfPageTexts(fixture("texto-y-escaneo.pdf"), { ocrServerUrl: "" })

    expect(read.pages).toHaveLength(2)
    expect(read.pages[0]).toContain("El examen final pesa el treinta por ciento de la nota.")
    expect(read.pages[1].trim()).toBe("")
    expect(read.ocrFailed).toEqual([])
  })

  it("sends only the scanned page to the OCR service, in Spanish, and puts what it reads in that page", async () => {
    open = await fakeOcr(() => ({ status: 200, json: { results: [line("Metodología activa: aprendizaje basado en proyectos", 200), line("y trabajo colaborativo en laboratorio", 260)] } }))

    const read = await pdfPageTexts(fixture("texto-y-escaneo.pdf"), { ocrServerUrl: open.url })

    expect(open.requests).toHaveLength(1)
    expect(open.requests[0]).toMatchObject({ type: "multipart/form-data", language: "es" })
    expect(open.requests[0].size).toBeGreaterThan(1000)
    expect(read.pages[0]).toContain("El examen final pesa el treinta por ciento de la nota.")
    expect(read.pages[1]).toMatch(/aprendizaje basado en proyectos/u)
    expect(read.ocrFailed).toEqual([])
  })

  it("lists a scanned page the OCR service answered nothing for: it may have failed, and the warning asks someone to look", async () => {
    open = await fakeOcr(() => ({ status: 200, json: { results: [] } }))

    const read = await pdfPageTexts(fixture("texto-y-escaneo.pdf"), { ocrServerUrl: open.url })

    expect(read.pages[1].trim()).toBe("")
    expect(read.ocrFailed).toEqual([2])
  })

  it("reads only the first MAX_OCR_PAGES scanned pages and lists the rest as not read", async () => {
    open = await fakeOcr((request) => ({ status: 200, json: { results: [line(`Página escaneada ${"abcdefghij"[request % 10].repeat(6)}${"klmnopqrst"[Math.floor(request / 10)].repeat(6)} con texto suficiente`, 300)] } }))
    const count = MAX_OCR_PAGES + 2

    const read = await pdfPageTexts(blankPdf(count), { ocrServerUrl: open.url })

    expect(read.pages).toHaveLength(count)
    expect(open.requests).toHaveLength(MAX_OCR_PAGES)
    expect(read.pages[MAX_OCR_PAGES - 1]).toContain("Página escaneada")
    expect(read.pages.slice(MAX_OCR_PAGES).map((page) => page.trim())).toEqual(["", ""])
    expect(read.ocrFailed).toEqual([MAX_OCR_PAGES + 1, MAX_OCR_PAGES + 2])
  }, 60_000)

  it("keeps the text pages and lists the scanned page when the OCR service says it is down, without asking it to read anything", async () => {
    open = await fakeOcr(() => ({ status: 500, json: { error: "sin memoria" } }), 503)

    const read = await pdfPageTexts(fixture("texto-y-escaneo.pdf"), { ocrServerUrl: open.url })

    expect(read.pages[0]).toContain("El examen final pesa el treinta por ciento de la nota.")
    expect(read.pages[1].trim()).toBe("")
    expect(read.ocrFailed).toEqual([2])
    expect(open.requests).toEqual([])
  })

  it("keeps the text pages when the OCR service is not there at all, quickly", async () => {
    const gone = await fakeOcr(() => ({ status: 200, json: { results: [] } }))
    const { url } = gone
    await gone.close()

    const started = Date.now()
    const read = await pdfPageTexts(fixture("texto-y-escaneo.pdf"), { ocrServerUrl: url })

    expect(read.pages[0]).toContain("El examen final pesa el treinta por ciento de la nota.")
    expect(read.ocrFailed).toEqual([2])
    // LiteParse alone would retry for over a minute.
    expect(Date.now() - started).toBeLessThan(10_000)
  })

  it("keeps once, on the first page, a line the reader strips because it repeats on every page", () => {
    const pages = ["a", "b", "c"].map((letter) => ({ text: `  Vigente desde marzo de 2026\n${letter.repeat(9)}\nUEB`, markdown: letter.repeat(9) }))

    expect(withStrippedLines(pages)).toEqual(["Vigente desde marzo de 2026\n\naaaaaaaaa", "bbbbbbbbb", "ccccccccc"])
  })

  it("uses the plain text of a page whose Markdown came out empty, and adds nothing when nothing was lost", () => {
    expect(withStrippedLines([{ text: "Solo texto", markdown: "" }, { text: "Uno", markdown: "**Uno**" }])).toEqual(["Solo texto", "**Uno**"])
  })

  it("gives the pages as Markdown, without image marks", async () => {
    const read = await pdfPageTexts(fixture("texto-y-escaneo.pdf"), { ocrServerUrl: "" })

    expect(read.pages.join("")).not.toContain("![")
  })

  it("does not ask the OCR service when every page has text", async () => {
    open = await fakeOcr(() => ({ status: 200, json: { results: [line("no debería leerse", 100)] } }))

    const read = await pdfPageTexts(fixture("solo-texto.pdf"), { ocrServerUrl: open.url })

    expect(read.pages).toHaveLength(1)
    expect(read.pages[0]).toContain("La asistencia minima es del setenta y cinco por ciento.")
    expect(read.pages[0]).not.toContain("no debería")
    expect(read.ocrFailed).toEqual([])
    expect(open.requests).toEqual([])
  })
})
