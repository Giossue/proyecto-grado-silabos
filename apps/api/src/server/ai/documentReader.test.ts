// @vitest-environment node
import { assistantChoiceFrom } from "@silabos/shared/lib/assistantProviders"
import { describe, expect, it, vi } from "vitest"
import { aiConfig } from "./config"
import { documentReaderFor, DocumentReaderUnavailable, UPLOAD_SECONDS, type ReadRequest } from "./documentReader"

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
const reader = (name: "deepseek" | "gemini", deps: ReturnType<typeof http>["deps"], files = cache().files, model?: string) => documentReaderFor(aiConfig(ENV, assistantChoiceFrom({ provider: name, model })), files, deps)!

describe("el lector de documentos", () => {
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
  it("sube el PDF con caducidad de siete días, lo recuerda y pregunta por él", async () => {
    const { calls, deps } = http(uploaded("file-1"), deepseekAnswer("El 70 %."))
    const { files, stored, seconds } = cache()
    expect(await reader("deepseek", deps, files).read(request())).toBe("El 70 %.")

    expect(calls[0].url).toBe("https://api.deepseek.com/files")
    const form = calls[0].body as FormData
    expect([...form.keys()]).toEqual(["purpose", "expires_after[anchor]", "expires_after[seconds]", "file"])
    expect(form.get("purpose")).toBe("rich_layout_recognition")
    expect(form.get("expires_after[seconds]")).toBe(String(UPLOAD_SECONDS))
    expect((form.get("file") as File).name).toBe("documento.pdf")
    expect([...stored]).toEqual([["lector:deepseek:v-2", "file-1"]])
    expect(seconds[0]).toBeLessThan(UPLOAD_SECONDS)
    expect(calls[1]).toMatchObject({
      url: "https://api.deepseek.com/chat/completions",
      headers: { Authorization: "Bearer clave-ds" },
      body: { model: "deepseek-flash", messages: [{ role: "system" }, { role: "user", content: [{ type: "text", text: "Documento 2: «Reglamento»" }, { type: "file", file_id: "file-1" }, { type: "text", text: "¿Cuántas faltas?" }] }] },
    })
  })

  it("no lo vuelve a subir mientras lo recuerda, y lo sube otra vez si DeepSeek ya no lo tiene", async () => {
    const known = http(deepseekAnswer("Sí."))
    await reader("deepseek", known.deps, cache({ "lector:deepseek:v-2": "file-1" }).files).read(request())
    expect(known.calls.map((call) => call.url)).toEqual(["https://api.deepseek.com/chat/completions"])

    const gone = http(new Response("", { status: 404 }), uploaded("file-2"), deepseekAnswer("Sí."))
    const { files, stored } = cache({ "lector:deepseek:v-2": "file-1" })
    expect(await reader("deepseek", gone.deps, files).read(request())).toBe("Sí.")
    expect(stored.get("lector:deepseek:v-2")).toBe("file-2")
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
