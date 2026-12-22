// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { aiConfig } from "./config"
import { documentReaderFor, DocumentReaderUnavailable, documentsPrompt, readersReady, type WholeDocument } from "./documentReader"

const ENV = { AI_DRIVER: "deepseek", AI_BASE_URL: "https://api.deepseek.com", AI_MODEL: "deepseek-v4-pro", AI_API_KEY: "clave-ds", GEMINI_API_KEY: "clave-g" }
const documents: WholeDocument[] = [{ number: 2, title: 'Reglamento "de" evaluación', pages: [{ page: 12, text: "Asistencia mínima del 70 %." }] }]

function http(...answers: (Response | Error)[]) {
  const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = []
  const sleep = vi.fn(async () => undefined)
  return {
    calls,
    sleep,
    deps: {
      sleep,
      fetch: async (url: string, init: RequestInit) => {
        calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) })
        const answer = answers.shift()!
        if (answer instanceof Error) throw answer
        return answer
      },
    },
  }
}

const deepseekAnswer = (content: string, finish_reason = "stop") => Response.json({ choices: [{ finish_reason, message: { content } }] })
const geminiAnswer = (text: string, status = "completed") => Response.json({ status, steps: [{ type: "thought", signature: "x" }, { type: "model_output", content: [{ type: "text", text }] }] })

describe("los lectores de documentos disponibles", () => {
  it("son los que tienen su clave en el servidor", () => {
    expect(readersReady(aiConfig(ENV))).toEqual(["deepseek", "gemini"])
    expect(readersReady(aiConfig({ ...ENV, GEMINI_API_KEY: "" }))).toEqual(["deepseek"])
    expect(readersReady(aiConfig({ GEMINI_API_KEY: "clave-g" }))).toEqual(["gemini"])
    expect(readersReady(aiConfig({ ...ENV, AI_DRIVER: "baseline", GEMINI_API_KEY: " " }))).toEqual([])
  })

  it("no cambia por otro el elegido cuando le falta la clave", () => {
    expect(documentReaderFor("gemini", aiConfig({ ...ENV, GEMINI_API_KEY: "" }))).toBeNull()
    expect(documentReaderFor("deepseek", aiConfig({ GEMINI_API_KEY: "clave-g" }))).toBeNull()
  })
})

describe("leer documentos completos", () => {
  it("manda los documentos con sus páginas antes de la pregunta, para aprovechar la caché del proveedor", () => {
    expect(documentsPrompt("¿Cuántas faltas?", documents)).toBe(
      '<documento numero="2" titulo="Reglamento de evaluación">\n<pagina numero="12">\nAsistencia mínima del 70 %.\n</pagina>\n</documento>\n\nPregunta: ¿Cuántas faltas?',
    )
  })

  it("pregunta a DeepSeek con su clave y su modelo de lectura", async () => {
    const { calls, deps } = http(deepseekAnswer(" El 70 % (documento 2, página 12). "))
    const answer = await documentReaderFor("deepseek", aiConfig(ENV), deps)!.read("¿Cuántas faltas?", documents)

    expect(answer).toBe("El 70 % (documento 2, página 12).")
    expect(calls[0]).toMatchObject({ url: "https://api.deepseek.com/chat/completions", headers: { Authorization: "Bearer clave-ds" }, body: { model: "deepseek-flash" } })
    expect(JSON.stringify(calls[0])).not.toContain("clave-g")
  })

  it("pregunta a Gemini sin que guarde nada y toma solo el texto de la respuesta", async () => {
    const { calls, deps } = http(geminiAnswer("El 70 %."))
    const answer = await documentReaderFor("gemini", aiConfig({ ...ENV, GEMINI_MODEL: "gemini-4-neon" }), deps)!.read("¿Cuántas faltas?", documents)

    expect(answer).toBe("El 70 %.")
    expect(calls[0]).toMatchObject({ url: "https://generativelanguage.googleapis.com/v1beta/interactions", headers: { "x-goog-api-key": "clave-g" }, body: { model: "gemini-4-neon", store: false } })
    expect(JSON.stringify(calls[0])).not.toContain("clave-ds")
  })

  it("vuelve a intentar una sola vez cuando el proveedor está ocupado", async () => {
    const recovered = http(new Response("", { status: 429 }), geminiAnswer("Sí."))
    expect(await documentReaderFor("gemini", aiConfig(ENV), recovered.deps)!.read("¿?", documents)).toBe("Sí.")
    expect(recovered.sleep).toHaveBeenCalledTimes(1)

    const busy = http(new Response("", { status: 503 }), new Response("", { status: 503 }))
    await expect(documentReaderFor("gemini", aiConfig(ENV), busy.deps)!.read("¿?", documents)).rejects.toThrow("código 503")
    expect(busy.calls).toHaveLength(2)
  })

  it("los dos intentos comparten el tiempo que se le da", async () => {
    const signals: AbortSignal[] = []
    const answers = [new Response("", { status: 503 }), geminiAnswer("Sí.")]
    const deps = { sleep: async () => undefined, fetch: async (_url: string, init: RequestInit) => (signals.push(init.signal!), answers.shift()!) }
    await documentReaderFor("gemini", aiConfig(ENV), deps)!.read("¿?", documents, 20)
    expect(signals).toHaveLength(2)
    expect(signals[0]).toBe(signals[1])
  })

  it("avisa sin mostrar claves si no responde, si la respuesta queda cortada o si llega vacía", async () => {
    const cases: ["deepseek" | "gemini", Response | Error][] = [
      ["deepseek", new Error("clave-ds")],
      ["deepseek", deepseekAnswer("A medias", "length")],
      ["deepseek", new Response("no es JSON")],
      ["gemini", geminiAnswer("A medias", "incomplete")],
      ["gemini", geminiAnswer("  ")],
      ["gemini", new Response("clave-g", { status: 400 })],
    ]
    for (const [name, answer] of cases) {
      const failed = await documentReaderFor(name, aiConfig(ENV), http(answer).deps)!.read("¿?", documents).catch((error: unknown) => error)
      expect(failed).toBeInstanceOf(DocumentReaderUnavailable)
      expect((failed as Error).message).not.toMatch(/clave-/)
    }
  })
})
