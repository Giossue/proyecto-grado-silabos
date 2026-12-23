// @vitest-environment node
import { describe, expect, it } from "vitest"
import golden from "./__fixtures__/laravel-gotenberg-golden.json"
import { convertDocx, convertFile, gotenbergSettings, stabilizePdf } from "./gotenbergConverter"

describe("GotenbergPdfConverter::stabilize", () => {
  it.each(golden.map((item, index) => [index, item] as const))("case %i matches Laravel byte for byte", (_index, item) => {
    const result = stabilizePdf(Buffer.from(item.pdf, "base64"), Buffer.from(item.docx, "base64"), item.generated_at)
    expect(result.toString("base64")).toBe(item.expected)
  })
})

describe("GotenbergPdfConverter::convert", () => {
  const docx = Buffer.from("PK docx")
  const settings = { url: "http://gotenberg.test", timeoutSeconds: 90 }

  it("posts the DOCX to LibreOffice and stabilizes the PDF", async () => {
    const calls: { url: string; name: string | null; size: number }[] = []
    const fetcher = async (url: string, init: RequestInit) => {
      const file = (init.body as FormData).get("files") as File
      calls.push({ url, name: file.name, size: file.size })
      return new Response("%PDF-1.7\n/CreationDate(D:20261124053012Z)\n%%EOF\n", { status: 200 })
    }
    const pdf = await convertDocx(docx, "2026-11-20T12:00:00+00:00", settings, fetcher)
    expect(calls).toEqual([{ url: "http://gotenberg.test/forms/libreoffice/convert", name: "silabo.docx", size: docx.length }])
    expect(pdf.toString("latin1")).toBe("%PDF-1.7\n/CreationDate(D:20261120120000Z00'00')\n%%EOF\n")
  })

  it("writes the institution as author and producer, and none when no title is given", async () => {
    const sent: (string | null)[] = []
    const fetcher = async (_url: string, init: RequestInit) => {
      const metadata = (init.body as FormData).get("metadata")
      sent.push(typeof metadata === "string" ? metadata : null)
      return new Response("%PDF-1.7\n%%EOF\n", { status: 200 })
    }
    await convertFile(docx, "a.docx", settings, fetcher, "Formato de sílabo")
    await convertFile(docx, "a.docx", settings, fetcher)
    expect(JSON.parse(sent[0] ?? "")).toEqual({ Title: "Formato de sílabo", Author: "Universidad Estatal de Bolívar", Creator: "Universidad Estatal de Bolívar", CreatorTool: "Sistema de sílabos UEB", Producer: "Sistema de sílabos UEB" })
    expect(sent[1]).toBeNull()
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
    expect(gotenbergSettings({ GOTENBERG_URL: "http://127.0.0.1:3010/" })).toEqual({ url: "http://127.0.0.1:3010", timeoutSeconds: 90, concurrency: 1 })
    expect(gotenbergSettings({ GOTENBERG_TIMEOUT: "15" })).toEqual({ url: "", timeoutSeconds: 15, concurrency: 1 })
    expect(["3", "0", "x"].map((value) => gotenbergSettings({ GOTENBERG_CONCURRENCY: value }).concurrency)).toEqual([3, 1, 1])
  })
})
