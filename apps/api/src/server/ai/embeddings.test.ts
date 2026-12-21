// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { embedDocuments, embeddingsEnabled, embeddingsSettings, queryEmbedder, vectorLiteral, VECTOR_SIZE } from "./embeddings"

const settings = { url: "http://embeddings" }
const vector = (value: number) => Array.from({ length: VECTOR_SIZE }, () => value)

function service(answer: (inputs: string[]) => Response) {
  const calls: { url: string; body: { inputs: string[]; normalize: boolean; truncate: boolean } }[] = []
  const fetcher = async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string)
    calls.push({ url, body })
    return answer(body.inputs)
  }
  return { calls, fetcher }
}

const working = () => service((inputs) => Response.json(inputs.map((text) => vector(text.length))))

describe("el servicio de embeddings", () => {
  it("está apagado sin dirección y le quita la barra final", () => {
    expect(embeddingsEnabled(embeddingsSettings({}))).toBe(false)
    expect(embeddingsSettings({ EMBEDDINGS_URL: "http://silabos-embeddings:80/" })).toEqual({ url: "http://silabos-embeddings:80" })
  })

  it("pide los vectores de los trozos por tandas y los devuelve en orden, sin el prefijo de las preguntas", async () => {
    const { calls, fetcher } = working()
    const texts = Array.from({ length: 20 }, (_, index) => "x".repeat(index + 1))

    const vectors = await embedDocuments(texts, settings, fetcher)

    expect(calls.map((call) => call.body.inputs.length)).toEqual([16, 4])
    expect(calls[0]).toMatchObject({ url: "http://embeddings/embed", body: { normalize: true, truncate: true } })
    expect(vectors.map(([first]) => first)).toEqual(texts.map((text) => text.length))
  })

  it("falla si el servicio contesta un error, otro tamaño o menos vectores", async () => {
    await expect(embedDocuments(["a"], settings, service(() => new Response("", { status: 503 })).fetcher)).rejects.toThrow("respondió 503")
    await expect(embedDocuments(["a"], settings, service(() => Response.json([[1, 2]])).fetcher)).rejects.toThrow("no sirven")
    await expect(embedDocuments(["a", "b"], settings, service(() => Response.json([vector(1)])).fetcher)).rejects.toThrow("no sirven")
  })

  it("le pone a la pregunta el prefijo del modelo", async () => {
    const { calls, fetcher } = working()
    expect(await queryEmbedder(settings, fetcher)("faltas")).toHaveLength(VECTOR_SIZE)
    expect(calls[0].body.inputs).toEqual(["query: faltas"])
  })

  it("devuelve nulo, para buscar por palabras, cuando está apagado o no contesta", async () => {
    const warn = vi.fn()
    const { calls, fetcher } = working()
    expect(await queryEmbedder({ url: "" }, fetcher, warn)("faltas")).toBeNull()
    expect(calls).toEqual([])
    expect(warn).not.toHaveBeenCalled()

    expect(await queryEmbedder(settings, async () => Promise.reject(new Error("caído")), warn)("faltas")).toBeNull()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("solo palabras"), { error: "caído" })
  })

  it("vuelve a pedir una sola vez, al momento, cuando se corta la conexión", async () => {
    const { calls, fetcher } = working()
    const cut = vi.fn(fetcher).mockRejectedValueOnce(new TypeError("fetch failed"))

    expect(await queryEmbedder(settings, cut)("faltas")).toHaveLength(VECTOR_SIZE)
    expect(cut).toHaveBeenCalledTimes(2)
    expect(calls).toHaveLength(1)
  })

  it("escribe el vector como lo lee pgvector", () => {
    expect(vectorLiteral([0.5, -1])).toBe("[0.5,-1]")
  })
})
