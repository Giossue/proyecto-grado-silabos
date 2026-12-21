export const VECTOR_SIZE = 1024

const BATCH = 16
const QUERY_PREFIX = "query: "
const QUERY_SECONDS = 10
const DOCUMENT_SECONDS = 300

export type EmbeddingsSettings = { url: string }
export type EmbeddingsFetcher = (url: string, init: RequestInit) => Promise<Response>

type Env = Record<string, string | undefined>

export function embeddingsSettings(env: Env = process.env): EmbeddingsSettings {
  return { url: (env.EMBEDDINGS_URL ?? "").replace(/\/+$/, "") }
}

export function embeddingsEnabled(settings: EmbeddingsSettings): boolean {
  return settings.url !== ""
}

const isVector = (value: unknown): value is number[] => Array.isArray(value) && value.length === VECTOR_SIZE && value.every((number) => typeof number === "number" && Number.isFinite(number))

async function embed(inputs: string[], seconds: number, settings: EmbeddingsSettings, fetcher: EmbeddingsFetcher): Promise<number[][]> {
  const signal = AbortSignal.timeout(seconds * 1000)
  const send = (): Promise<Response> =>
    fetcher(`${settings.url}/embed`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ inputs, normalize: true, truncate: true }), signal })
  const response = await send().catch((error: unknown) => {
    if (signal.aborted) throw error
    return send()
  })
  if (!response.ok) throw new Error(`El servicio de embeddings respondió ${response.status}.`)
  const vectors: unknown = await response.json()
  if (!Array.isArray(vectors) || vectors.length !== inputs.length || !vectors.every(isVector)) throw new Error("El servicio de embeddings devolvió vectores que no sirven.")
  return vectors
}

export async function embedDocuments(texts: string[], settings: EmbeddingsSettings = embeddingsSettings(), fetcher: EmbeddingsFetcher = fetch): Promise<number[][]> {
  const vectors: number[][] = []
  for (let start = 0; start < texts.length; start += BATCH) vectors.push(...(await embed(texts.slice(start, start + BATCH), DOCUMENT_SECONDS, settings, fetcher)))
  return vectors
}

export type QueryEmbedder = (query: string) => Promise<number[] | null>

export function queryEmbedder(settings: EmbeddingsSettings = embeddingsSettings(), fetcher: EmbeddingsFetcher = fetch, warn: (message: string, context: Record<string, string>) => void = console.warn): QueryEmbedder {
  return async (query) => {
    if (!embeddingsEnabled(settings)) return null
    try {
      return (await embed([QUERY_PREFIX + query], QUERY_SECONDS, settings, fetcher))[0]
    } catch (error) {
      warn("La búsqueda en documentos de apoyo usa solo palabras: el servicio de embeddings no contestó.", { error: error instanceof Error ? error.message : String(error) })
      return null
    }
  }
}

export const vectorLiteral = (vector: number[]): string => `[${vector.join(",")}]`
