// @vitest-environment node
import { PDFDocument } from "pdf-lib"
import { describe, expect, it, vi } from "vitest"
import golden from "./__fixtures__/laravel-pdf-golden.json"
import { convertDocx, convertFile, converterSettings, stabilizePdf } from "./pdfConverter"

describe("PdfConverter::stabilize", () => {
  it.each(golden.map((item, index) => [index, item] as const))("case %i matches Laravel byte for byte", (_index, item) => {
    const result = stabilizePdf(Buffer.from(item.pdf, "base64"), Buffer.from(item.docx, "base64"), item.generated_at)
    expect(result.toString("base64")).toBe(item.expected)
  })
})

describe("PdfConverter::convert", () => {
  const docx = Buffer.from("PK docx")
  const settings = { url: "http://collabora.test", timeoutSeconds: 90, concurrency: 1 }

  it("posts the DOCX to the converter and stabilizes the PDF", async () => {
    const calls: { url: string; name: string | null; size: number }[] = []
    const fetcher = async (url: string, init: RequestInit) => {
      const file = (init.body as FormData).get("data") as File
      calls.push({ url, name: file.name, size: file.size })
      return new Response("%PDF-1.7\n/CreationDate(D:20261124053012Z)\n%%EOF\n", { status: 200 })
    }
    const pdf = await convertDocx(docx, "2026-11-20T12:00:00+00:00", settings, fetcher)
    expect(calls).toEqual([{ url: "http://collabora.test/cool/convert-to/pdf", name: "silabo.docx", size: docx.length }])
    expect(pdf.toString("latin1")).toBe("%PDF-1.7\n/CreationDate(D:20261120120000Z00'00')\n%%EOF\n")
  })

  it("writes the institution as author and producer, and leaves the PDF as it came when no title is given", async () => {
    const blank = await PDFDocument.create()
    blank.addPage()
    const original = Buffer.from(await blank.save())
    const fetcher = async () => new Response(new Uint8Array(original), { status: 200 })
    const titled = await convertFile(docx, "a.docx", settings, fetcher, "Formato de sílabo")
    const read = await PDFDocument.load(titled, { updateMetadata: false })
    expect([read.getTitle(), read.getAuthor(), read.getCreator(), read.getProducer()]).toEqual(["Formato de sílabo", "Universidad Estatal de Bolívar", "Universidad Estatal de Bolívar", "Sistema de sílabos UEB"])
    expect(titled.subarray(-6).toString()).toBe("%%EOF\n")
    expect(await convertFile(docx, "a.docx", settings, fetcher)).toEqual(original)
  })

  it("writes the title of the official PDF, with its fixed dates, and gives the same bytes for the same document", async () => {
    const blank = await PDFDocument.create()
    blank.addPage()
    blank.setCreationDate(new Date("2026-11-24T05:30:12Z"))
    const original = Buffer.from(await blank.save({ useObjectStreams: false }))
    const make = () => convertDocx(docx, "2026-11-20T12:00:00+00:00", settings, async () => new Response(new Uint8Array(original), { status: 200 }), "Sílabo Cálculo")
    const official = await make()
    const read = await PDFDocument.load(official, { updateMetadata: false })
    expect([read.getTitle(), read.getAuthor()]).toEqual(["Sílabo Cálculo", "Universidad Estatal de Bolívar"])
    expect(official.subarray(-6).toString()).toBe("%%EOF\n")
    expect((await make()).equals(official)).toBe(true)
  })

  it("still gives the PDF when its title cannot be written", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    expect((await convertFile(docx, "a.docx", settings, async () => new Response("%PDF-roto", { status: 200 }), "Sílabo")).toString()).toBe("%PDF-roto")
    expect(warned).toHaveBeenCalledOnce()
    warned.mockRestore()
  })

  it("fails with the Laravel messages", async () => {
    await expect(convertDocx(docx, "x", settings, async () => new Response("nope", { status: 503 }))).rejects.toThrow("El servicio de conversión a PDF respondió 503.")
    await expect(convertDocx(docx, "x", settings, async () => new Response("<html>", { status: 200 }))).rejects.toThrow("El servicio de conversión a PDF respondió 200.")
    await expect(
      convertDocx(docx, "x", settings, async () => {
        throw new TypeError("fetch failed")
      }),
    ).rejects.toThrow("El servicio de conversión a PDF no respondió.")
  })

  const pdf = () => new Response("%PDF-1.7\n%%EOF\n", { status: 200 })

  it("sends one document at a time and starts the next one when the previous ends, even if it fails", async () => {
    const answers: ((response: Response) => void)[] = []
    const fetcher = () => new Promise<Response>((resolve) => answers.push(resolve))
    const settle = () => new Promise((resolve) => setImmediate(resolve))
    const [first, second, third] = [1, 2, 3].map((number) => convertFile(docx, `${number}.docx`, settings, fetcher))
    await settle()
    expect(answers).toHaveLength(1)
    answers[0]!(new Response("no", { status: 400 }))
    await expect(first).rejects.toThrow("respondió 400")
    await settle()
    expect(answers).toHaveLength(2)
    answers[1]!(pdf())
    await second
    await settle()
    answers[2]!(pdf())
    await expect(third).resolves.toBeInstanceOf(Buffer)
  })

  it("sends as many at once as configured", async () => {
    let running = 0
    let most = 0
    const fetcher = async () => {
      most = Math.max(most, (running += 1))
      await new Promise((resolve) => setImmediate(resolve))
      running -= 1
      return pdf()
    }
    await Promise.all([1, 2, 3, 4, 5].map(() => convertFile(docx, "a.docx", { ...settings, concurrency: 2 }, fetcher)))
    expect(most).toBe(2)
  })

  it("tries again when the converter is busy", async () => {
    const statuses = [503, 429]
    let calls = 0
    await convertFile(docx, "a.docx", settings, async () => {
      calls += 1
      const status = statuses.shift()
      return status === undefined ? pdf() : new Response("ocupado", { status })
    })
    expect(calls).toBe(3)
  })

  it("gives up its turn when the wait runs out, without calling the converter", async () => {
    let finish: (response: Response) => void = () => undefined
    let calls = 0
    const slow = convertFile(docx, "a.docx", settings, () => new Promise((resolve) => (finish = resolve)))
    await expect(convertFile(docx, "b.docx", { ...settings, timeoutSeconds: 0.02 }, async () => ((calls += 1), pdf()))).rejects.toThrow("El servicio de conversión a PDF no respondió.")
    finish(pdf())
    await slow
    await convertFile(docx, "c.docx", settings, async () => ((calls += 1), pdf()))
    expect(calls).toBe(1)
  })

  it("reads the Laravel settings", () => {
    expect(converterSettings({ COLLABORA_URL: "http://127.0.0.1:3010/" })).toEqual({ url: "http://127.0.0.1:3010", timeoutSeconds: 90, concurrency: 2 })
    expect(converterSettings({ COLLABORA_TIMEOUT: "15" })).toEqual({ url: "", timeoutSeconds: 15, concurrency: 2 })
    expect(["3", "0", "x"].map((value) => converterSettings({ COLLABORA_CONCURRENCY: value }).concurrency)).toEqual([3, 2, 2])
  })
})
