// @vitest-environment node
import { assistantChoiceFrom } from "@silabos/shared/lib/assistantProviders"
import { describe, expect, it, vi } from "vitest"
import { aiConfig } from "./config"
import { PICTURES_PER_READING, type PageTotal, type Pictures } from "./deepseekReader"
import { DocumentReaderCut, documentReaderFor, DocumentReaderUnavailable, READER_INSTRUCTIONS, UPLOAD_SECONDS, type ReadRequest } from "./documentReader"

const ENV = { AI_API_KEY: "clave-ds", GEMINI_API_KEY: "clave-g" }
const PDF = Buffer.from("%PDF-prueba")
const request = (extra: Partial<ReadRequest> = {}): ReadRequest => ({ instructions: "Lee.", question: "¿Cuántas faltas?", documents: [{ number: 2, title: "Reglamento", fileId: "v-2", pdf: PDF }], seconds: 60, ...extra })

function cache(initial: Record<string, string> = {}) {
  const stored = new Map(Object.entries(initial))
  const seconds: number[] = []
  return {
    stored,
    seconds,
    files: {
      get: async (key: string) => stored.get(key) ?? null,
      set: async (key: string, value: string, given: number) => (seconds.push(given), stored.set(key, value)),
      forget: async (key: string) => stored.delete(key),
    },
  }
}

type Sent = { url: string; headers: Record<string, string>; body: Record<string, unknown> | FormData; signal: AbortSignal }

function http(...answers: (Response | Error)[]) {
  const calls: Sent[] = []
  const sleep = vi.fn(async () => undefined)
  const fetch = async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: init.body instanceof FormData ? init.body : JSON.parse(init.body as string), signal: init.signal! })
    const answer = answers.shift()!
    if (answer instanceof Error) throw answer
    return answer
  }
  return { calls, sleep, deps: { sleep, fetch } }
}

const uploaded = (id: string) => Response.json({ id })
const deepseekAnswer = (content: string, finish_reason = "stop") => Response.json({ choices: [{ finish_reason, message: { content } }] })
const geminiAnswer = (text: string, status = "completed") => Response.json({ status, steps: [{ type: "thought", signature: "x" }, { type: "model_output", content: [{ type: "text", text }] }] })
const NONE: Pictures = async () => []
const reader = (name: "deepseek" | "gemini", deps: ReturnType<typeof http>["deps"], files = cache().files, model?: string, pictures = NONE, total: PageTotal = async () => 0) => documentReaderFor(aiConfig(ENV, assistantChoiceFrom({ provider: name, model })), files, deps, pictures, total)!
const KEY = "lector:deepseek:paginas:v-2"
const remembered = (pdf: string | null, ...pages: { page: number; images: string[] }[]) => JSON.stringify({ pdf, pages })

describe("el lector de documentos", () => {
  it("busca la regla que decide dónde cae un valor antes de decir que una escala no lo cubre", () => {
    expect(READER_INSTRUCTIONS).toMatch(/no cae en ningún tramo de una escala.+redondeo.+para qué calificación/u)
  })

  it("es la IA elegida, y no hay lector si le falta la clave o con el simulador", () => {
    expect(documentReaderFor(aiConfig({ ...ENV, GEMINI_API_KEY: "" }, assistantChoiceFrom({ provider: "gemini" })), cache().files)).toBeNull()
    expect(documentReaderFor(aiConfig({ GEMINI_API_KEY: "clave-g" }), cache().files)).toBeNull()
    expect(documentReaderFor(aiConfig({ ...ENV, AI_DRIVER: "baseline" }), cache().files)).toBeNull()
  })
})

describe("leer con Gemini", () => {
  it("manda el PDF dentro del pedido, antes de la pregunta y sin que Google lo guarde", async () => {
    const { calls, deps } = http(geminiAnswer(" El 70 %. "))
    expect(await reader("gemini", deps, undefined, "gemini-4-neon").read(request())).toBe("El 70 %.")
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      url: "https://generativelanguage.googleapis.com/v1beta/interactions",
      headers: { "x-goog-api-key": "clave-g" },
      body: {
        model: "gemini-4-neon",
        store: false,
        system_instruction: "Lee.",
        input: [
          { type: "text", text: "Documento 2: «Reglamento»" },
          { type: "document", data: PDF.toString("base64"), mime_type: "application/pdf" },
          { type: "text", text: "¿Cuántas faltas?" },
        ],
        generation_config: { thinking_level: "low" },
      },
    })
    expect(JSON.stringify(calls[0])).not.toContain("clave-ds")
  })
})

describe("leer con DeepSeek", () => {
  const contentOf = (call: Sent) => ((call.body as Record<string, unknown>).messages as { content: unknown[] }[])[1].content
  const purposes = (calls: Sent[]) => calls.flatMap(({ body }) => (body instanceof FormData ? [`${body.get("purpose") as string}:${(body.get("file") as File).name}`] : []))

  it("sube el PDF con caducidad de siete días, lo recuerda y pregunta por él razonando poco", async () => {
    const { calls, deps } = http(uploaded("file-1"), deepseekAnswer("El 70 %."))
    const { files, stored, seconds } = cache()
    expect(await reader("deepseek", deps, files).read(request())).toBe("El 70 %.")

    expect(calls[0].url).toBe("https://api.deepseek.com/files")
    const form = calls[0].body as FormData
    expect([...form.keys()]).toEqual(["purpose", "expires_after[anchor]", "expires_after[seconds]", "file"])
    expect(form.get("purpose")).toBe("rich_layout_recognition")
    expect(form.get("expires_after[seconds]")).toBe(String(UPLOAD_SECONDS))
    expect((form.get("file") as File).name).toBe("documento.pdf")
    expect([...stored]).toEqual([[KEY, remembered("file-1")]])
    expect(seconds[0]).toBeLessThan(UPLOAD_SECONDS)
    expect(calls[1]).toMatchObject({
      url: "https://api.deepseek.com/chat/completions",
      headers: { Authorization: "Bearer clave-ds" },
      body: { model: "deepseek-flash", thinking: { type: "enabled" }, reasoning_effort: "low", max_tokens: 32768, messages: [{ role: "system" }, { role: "user", content: [{ type: "text", text: "Documento 2: «Reglamento»" }, { type: "file", file_id: "file-1" }, { type: "text", text: "¿Cuántas faltas?" }] }] },
    })
    expect(calls[1].body).not.toHaveProperty("response_format")
  })

  it("agrega como imagen las páginas que hay que ver, después de todos los textos", async () => {
    const pictures: Pictures = async (pdf) => (pdf.equals(PDF) ? [{ page: 3, images: [Buffer.from("a")] }, { page: 7, images: ["b", "c", "d"].map((part) => Buffer.from(part)) }] : [])
    const { calls, deps } = http(uploaded("pdf-2"), uploaded("pdf-5"), uploaded("i-1"), uploaded("i-2"), uploaded("i-3"), uploaded("i-4"), deepseekAnswer("Sí."))
    const { files, stored } = cache()
    const documents = [...request().documents, { number: 5, title: "Guía", fileId: "v-5", pdf: Buffer.from("%PDF-otro") }]

    await reader("deepseek", deps, files, undefined, pictures).read(request({ documents }))

    expect(purposes(calls)).toEqual(["rich_layout_recognition:documento.pdf", "rich_layout_recognition:documento.pdf", "user_data:pagina-3-0.jpg", "user_data:pagina-7-0.jpg", "user_data:pagina-7-1.jpg", "user_data:pagina-7-2.jpg"])
    expect(contentOf(calls.at(-1)!)).toEqual([
      { type: "text", text: "Documento 2: «Reglamento»" },
      { type: "file", file_id: "pdf-2" },
      { type: "text", text: "Documento 5: «Guía»" },
      { type: "file", file_id: "pdf-5" },
      { type: "text", text: expect.stringContaining("vale la imagen") },
      { type: "text", text: "Página 3 del documento 2:" },
      { type: "file", file_id: "i-1" },
      { type: "text", text: "Página 7 del documento 2, completa y después en 2 partes que se traslapan, de izquierda a derecha y de arriba abajo:" },
      ...["i-2", "i-3", "i-4"].map((id) => ({ type: "file", file_id: id })),
      { type: "text", text: "¿Cuántas faltas?" },
    ])
    expect(stored.get(KEY)).toBe(remembered("pdf-2", { page: 3, images: ["i-1"] }, { page: 7, images: ["i-2", "i-3", "i-4"] }))
  })

  it("no vuelve a subir ni a mirar las páginas mientras lo recuerda, y lo sube otra vez si DeepSeek ya no lo tiene", async () => {
    const look = vi.fn(NONE)
    const known = http(deepseekAnswer("Sí."))
    await reader("deepseek", known.deps, cache({ [KEY]: remembered("file-1", { page: 1, images: ["i-1"] }) }).files, undefined, look).read(request())
    expect(known.calls.map((call) => call.url)).toEqual(["https://api.deepseek.com/chat/completions"])
    expect(JSON.stringify(contentOf(known.calls[0]))).toContain('"file_id":"i-1"')
    expect(look).not.toHaveBeenCalled()

    for (const before of [remembered("file-1"), "file-1"]) {
      const gone = before.startsWith("{") ? http(new Response("", { status: 404 }), uploaded("file-2"), deepseekAnswer("Sí.")) : http(uploaded("file-2"), deepseekAnswer("Sí."))
      const { files, stored } = cache({ [KEY]: before })
      expect(await reader("deepseek", gone.deps, files).read(request())).toBe("Sí.")
      expect(stored.get(KEY)).toBe(remembered("file-2"))
    }
  })

  it("pregunta qué páginas le llegaron a DeepSeek y agrega como imagen las que perdió al convertir el PDF", async () => {
    const asked: ({ every?: boolean; only?: number[] } | undefined)[] = []
    const pictures: Pictures = async (_pdf, options) => {
      asked.push(options)
      return (options?.only ?? [3]).map((page) => ({ page, images: [Buffer.from(`p${page}`)] }))
    }
    const usage = { prompt_tokens: 31000, completion_tokens: 20, prompt_cache_hit_tokens: 0 }
    const received = Response.json({ usage, choices: [{ finish_reason: "stop", message: { content: '{"recibidas":[[1,7],[10,11],[13,33]]}' } }] })
    const { calls, deps } = http(uploaded("pdf-2"), received, uploaded("i-3"), uploaded("i-8"), uploaded("i-9"), uploaded("i-12"), uploaded("i-34"), deepseekAnswer("Sí."))
    const { files, stored } = cache()
    const spent = vi.fn()

    expect(await reader("deepseek", deps, files, undefined, pictures, async () => 34).read(request(), spent)).toBe("Sí.")

    expect(asked).toEqual([undefined, { only: [8, 9, 12, 34] }])
    const check = calls.find(({ body }) => !(body instanceof FormData))!
    expect(check.body).toMatchObject({ thinking: { type: "disabled" }, response_format: { type: "json_object" }, messages: [{ role: "user", content: [{ type: "file", file_id: "pdf-2" }, { type: "text", text: expect.stringContaining("recibidas") }] }] })
    expect(spent.mock.calls).toEqual([["deepseek-flash", { prompt: 31000, completion: 20, cached: 0 }, true], ["deepseek-flash", expect.anything()]])
    const pages = [3, 8, 9, 12, 34]
    expect(stored.get(KEY)).toBe(remembered("pdf-2", ...pages.map((page) => ({ page, images: [`i-${page}`] }))))
    for (const page of pages) expect(JSON.stringify(contentOf(calls.at(-1)!))).toContain(`Página ${page} del documento 2:`)
  })

  it("no agrega nada si llegaron todas, y si no pudo saberlo lee igual y lo vuelve a comprobar pronto", async () => {
    const silent = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    for (const [answer, kept] of [
      ['{"recibidas":[[1,34]]}', true],
      ["No lo sé", false],
      ['{"recibidas":[]}', false],
    ] as const) {
      const { calls, deps } = http(uploaded("pdf-2"), deepseekAnswer(answer), deepseekAnswer("Sí."))
      const { files, stored, seconds } = cache()
      expect(await reader("deepseek", deps, files, undefined, NONE, async () => 34).read(request())).toBe("Sí.")
      expect(calls).toHaveLength(3)
      expect(stored.get(KEY)).toBe(remembered("pdf-2"))
      expect(seconds[0] > 3600, answer).toBe(kept)
    }
    silent.mockRestore()
  })

  it("lee como antes si no puede sacar o subir las imágenes, y lo vuelve a intentar pronto", async () => {
    const silent = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const missing = Object.assign(new Error("spawn pdfinfo ENOENT"), { code: "ENOENT" })
    for (const [pictures, answers] of [
      [async () => Promise.reject(missing), [uploaded("file-1"), deepseekAnswer("Sí.")]],
      [async () => [{ page: 1, images: [Buffer.from("a")] }], [uploaded("file-1"), new Response("", { status: 413 }), deepseekAnswer("Sí.")]],
    ] as [Pictures, Response[]][]) {
      const { files, stored, seconds } = cache()
      expect(await reader("deepseek", http(...answers).deps, files, undefined, pictures).read(request())).toBe("Sí.")
      expect(stored.get(KEY)).toBe(remembered("file-1"))
      expect(seconds).toEqual([3600])
    }
    expect(silent).toHaveBeenCalledTimes(2)
    silent.mockRestore()
  })

  it("no recuerda un documento sin imágenes si lo que faltó fue tiempo", async () => {
    vi.useFakeTimers()
    try {
      const late: Pictures = () => new Promise((_resolve, reject) => setTimeout(() => reject(new Error("tarde")), 61_000))
      const { files, stored } = cache()
      const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
        const controller = new AbortController()
        setTimeout(() => controller.abort(), ms)
        return controller.signal
      })
      const reading = reader("deepseek", http(uploaded("file-1")).deps, files, undefined, late).read(request()).catch((error: Error) => error.message)
      await vi.advanceTimersByTimeAsync(62_000)
      expect(await reading).toBe("tarde")
      expect(stored.size).toBe(0)
      timeout.mockRestore()
    } finally {
      vi.useRealTimers()
    }
  })

  it("le da solo las páginas como imagen si DeepSeek no puede interpretar el PDF, y lo reintenta pronto si la falla fue pasajera", async () => {
    const pictures: Pictures = async (_pdf, options) => (options?.every ? [{ page: 1, images: [Buffer.from("a")] }] : [])
    const passing = cache()
    await reader("deepseek", http(new Response("", { status: 504 }), new Response("", { status: 504 }), uploaded("i-1"), deepseekAnswer("Sí.")).deps, passing.files, undefined, pictures).read(request())
    expect(passing.seconds).toEqual([3600])

    const { calls, deps } = http(new Response("", { status: 400 }), uploaded("i-1"), deepseekAnswer("Sí."))
    const { files, stored, seconds } = cache()

    await reader("deepseek", deps, files, undefined, pictures).read(request())

    expect(stored.get(KEY)).toBe(remembered(null, { page: 1, images: ["i-1"] }))
    expect(seconds).toEqual([UPLOAD_SECONDS - 3600])
    expect(contentOf(calls.at(-1)!)).toEqual([
      { type: "text", text: expect.stringMatching(/^Documento 2: «Reglamento»\. No se pudo sacar su texto: solo van, como imagen, las páginas que siguen\./) },
      { type: "text", text: expect.stringContaining("vale la imagen") },
      { type: "text", text: "Página 1 del documento 2:" },
      { type: "file", file_id: "i-1" },
      { type: "text", text: "¿Cuántas faltas?" },
    ])
  })

  it("no pasa del tope de imágenes por lectura: deja una por página y las reparte, con ventaja para el documento que no tiene texto", async () => {
    const pages = (from: number, images: number) => Array.from({ length: from === 400 ? 10 : 30 }, (_, index) => ({ page: from + index, images: Array.from({ length: images }, (_unused, part) => `p${from + index}-${part}`) }))
    const { calls, deps } = http(deepseekAnswer("Sí."))
    const documents = [2, 3, 4, 5].map((number) => ({ number, title: `D${number}`, fileId: `v-${number}`, pdf: PDF }))
    const { files } = cache(Object.fromEntries(documents.map(({ number }) => [`lector:deepseek:paginas:v-${number}`, remembered(number === 5 ? null : `pdf-${number}`, ...pages(number * 100, 3))])))

    await reader("deepseek", deps, files).read(request({ documents }))

    const ids = contentOf(calls[0]).flatMap((part) => ("file_id" in (part as object) ? [(part as { file_id: string }).file_id] : []))
    expect(ids.filter((id) => id.startsWith("p") && !id.startsWith("pdf"))).toHaveLength(PICTURES_PER_READING)
    expect(ids.filter((id) => /^p\d+-[12]$/.test(id))).toEqual([])
    expect(ids.filter((id) => id.startsWith("pdf"))).toHaveLength(3)
    expect([2, 3, 4, 5].map((number) => ids.filter((id) => id.startsWith(`p${number}`)).length)).toEqual([30, 26, 10, 30])
  })

  it("pide un JSON y el espacio que haga falta cuando se lo dicen, y avisa si la respuesta llegó cortada", async () => {
    const { calls, deps } = http(uploaded("f"), deepseekAnswer("{}"))
    await reader("deepseek", deps).read(request({ json: true, output: 64000 }))
    expect(calls[1].body).toMatchObject({ response_format: { type: "json_object" }, max_tokens: 64000 })

    await expect(reader("deepseek", http(uploaded("f"), deepseekAnswer("A medias", "length")).deps).read(request())).rejects.toBeInstanceOf(DocumentReaderCut)
    await expect(reader("gemini", http(geminiAnswer("A medias", "incomplete")).deps).read(request())).rejects.toBeInstanceOf(DocumentReaderCut)
  })
})

describe("lo que gasta una lectura", () => {
  it("se avisa con el modelo que leyó y sus tokens, también si la respuesta no sirve", async () => {
    const spent: unknown[] = []
    const note = (model: string, usage: unknown) => void spent.push([model, usage])
    const gemini = { status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "Sí." }] }], usage: { total_input_tokens: 11000, total_output_tokens: 90, total_thought_tokens: 10, total_cached_tokens: 4000 } }
    const deepseek = { choices: [{ finish_reason: "length", message: { content: "A medias" } }], usage: { prompt_tokens: 9000, completion_tokens: 50, prompt_cache_hit_tokens: 8000 } }

    await reader("gemini", http(Response.json(gemini)).deps).read(request(), note)
    await reader("deepseek", http(uploaded("f"), Response.json(deepseek)).deps).read(request(), note).catch(() => undefined)

    expect(spent).toEqual([
      ["gemini-helium", { prompt: 11000, completion: 100, cached: 4000 }],
      ["deepseek-flash", { prompt: 9000, completion: 50, cached: 8000 }],
    ])
  })
})

describe("cuando el lector falla", () => {
  it("vuelve a intentar una sola vez si está ocupado, dentro del mismo tiempo", async () => {
    const recovered = http(new Response("", { status: 429 }), geminiAnswer("Sí."))
    expect(await reader("gemini", recovered.deps).read(request())).toBe("Sí.")
    expect(recovered.sleep).toHaveBeenCalledTimes(1)
    expect(recovered.calls[0].signal).toBe(recovered.calls[1].signal)

    const busy = http(new Response("", { status: 503 }), new Response("", { status: 503 }))
    await expect(reader("gemini", busy.deps).read(request())).rejects.toThrow("código 503")
    expect(busy.calls).toHaveLength(2)
  })

  it("avisa sin mostrar claves si no responde, si la respuesta queda cortada o si llega vacía", async () => {
    const cases: ["deepseek" | "gemini", (Response | Error)[]][] = [
      ["deepseek", [new Error("clave-ds")]],
      ["deepseek", [Response.json({})]],
      ["deepseek", [new Response("clave-ds", { status: 400 })]],
      ["deepseek", [uploaded("f"), deepseekAnswer("A medias", "length")]],
      ["deepseek", [uploaded("f"), new Response("no es JSON")]],
      ["gemini", [geminiAnswer("A medias", "incomplete")]],
      ["gemini", [geminiAnswer("  ")]],
      ["gemini", [new Response("clave-g", { status: 400 })]],
    ]
    for (const [name, answers] of cases) {
      const failed = await reader(name, http(...answers).deps).read(request()).catch((error: unknown) => error)
      expect(failed).toBeInstanceOf(DocumentReaderUnavailable)
      expect((failed as Error).message).not.toMatch(/clave-/)
    }
  })
})
