import { trustedSitesFrom } from "@silabos/shared/schemas/operations"
import type { AiConfig } from "./config"
import { defaultHttpDeps, type HttpDeps } from "./gateway"

export type WebHit = { titulo: string; url: string; resumen: string }
export type WebPage = { titulo: string; url: string; contenido: string }
/** A page found or read in one answer; `n` is the number the model cites it with, «[n]». */
export type WebSource = { n: number; titulo: string; url: string; sitio: string; resumen: string }
export type WebSearch = { sites: readonly string[]; search(query: string): Promise<WebHit[]>; read(url: string): Promise<WebPage> }

export class WebSearchUnavailable extends Error {}
export class WebPageRefused extends Error {}

const SEARCH_COUNT = 10
const MAX_HITS = 5
const TITLE_CHARACTERS = 300
const SUMMARY_CHARACTERS = 600
const CONTENT_CHARACTERS = 8000
const MAX_BYTES = 1048576

const NO_ANSWER = "La búsqueda en internet no respondió."
const INVALID_ANSWER = "La búsqueda en internet devolvió una respuesta no válida."
const REFUSED = "Solo se pueden leer direcciones https de las páginas confiables."

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const textOf = (value: unknown): string => (typeof value === "string" ? value.trim() : "")
const cut = (value: string, limit: number): string => Array.from(value).slice(0, limit).join("")

function originOf(baseUrl: string): string | null {
  let url: URL
  try {
    url = new URL(baseUrl.trim())
  } catch {
    return null
  }
  return url.protocol === "https:" && url.username === "" && url.password === "" ? url.origin : null
}

async function cappedText(response: Response): Promise<string> {
  if (Number(response.headers.get("content-length")) > MAX_BYTES) throw new WebSearchUnavailable(INVALID_ANSWER)
  if (response.body === null) return ""
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel().catch(() => undefined)
      throw new WebSearchUnavailable(INVALID_ANSWER)
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString("utf8")
}

export function webSearchOn(config: AiConfig, sites: readonly string[], deps: HttpDeps = defaultHttpDeps): WebSearch | null {
  const trusted = trustedSitesFrom(sites)
  const origin = originOf(config.baseUrl)
  const apiKey = config.apiKey.trim()
  if (trusted.length === 0 || config.driver.trim().toLowerCase() !== "deepseek" || origin === null || apiKey === "" || /[\r\n]/.test(apiKey)) return null

  const allowed = (host: string): boolean => trusted.some((site) => host === site || host.endsWith(`.${site}`))

  function trustedUrl(value: unknown): URL | null {
    if (typeof value !== "string") return null
    let url: URL
    try {
      url = new URL(value.trim())
    } catch {
      return null
    }
    return url.protocol === "https:" && allowed(url.hostname.replace(/\.$/, "")) ? url : null
  }

  async function post(path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    let response: Response
    try {
      response = await deps.fetch(`${origin}${path}`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        redirect: "manual",
        signal: AbortSignal.timeout(config.timeoutSeconds * 1000),
      })
    } catch {
      throw new WebSearchUnavailable(NO_ANSWER)
    }
    if (response.status < 200 || response.status >= 300) {
      await response.body?.cancel().catch(() => undefined)
      throw new WebSearchUnavailable(`La búsqueda en internet respondió con el código ${response.status}.`)
    }
    let text: string
    try {
      text = await cappedText(response)
    } catch (error) {
      throw error instanceof WebSearchUnavailable ? error : new WebSearchUnavailable(NO_ANSWER)
    }
    let decoded: unknown
    try {
      decoded = JSON.parse(text)
    } catch {
      throw new WebSearchUnavailable(INVALID_ANSWER)
    }
    if (!isRecord(decoded)) throw new WebSearchUnavailable(INVALID_ANSWER)
    return decoded
  }

  return {
    sites: trusted,
    async search(query) {
      const terms = query.trim()
      if (terms === "") return []
      // The Search API finds nothing with «site:a OR site:b», so each page is searched on its own, all at once.
      const answers = await Promise.allSettled(
        trusted.map(async (site) => {
          const answer = await post("/v1/tools/search", { query: `${terms} site:${site}`, count: SEARCH_COUNT })
          if (!Array.isArray(answer.results)) throw new WebSearchUnavailable(INVALID_ANSWER)
          return answer.results as unknown[]
        }),
      )
      const lists = answers.flatMap((answer) => (answer.status === "fulfilled" ? [answer.value] : []))
      if (lists.length === 0) throw (answers[0] as PromiseRejectedResult).reason
      const hits: WebHit[] = []
      const seen = new Set<string>()
      const rounds = Math.max(...lists.map((list) => list.length))
      for (let index = 0; index < rounds && hits.length < MAX_HITS; index++) {
        for (const list of lists) {
          if (hits.length === MAX_HITS) break
          const result = list[index]
          if (!isRecord(result)) continue
          const url = trustedUrl(result.url)
          if (url === null || seen.has(url.href)) continue
          seen.add(url.href)
          hits.push({ titulo: cut(textOf(result.title), TITLE_CHARACTERS), url: url.href, resumen: cut(textOf(result.summary) || textOf(result.snippet), SUMMARY_CHARACTERS) })
        }
      }
      return hits
    },
    async read(address) {
      const url = trustedUrl(address)
      if (url === null) throw new WebPageRefused(REFUSED)
      const answer = await post("/v1/tools/fetch", { url: url.href })
      if (typeof answer.content !== "string") throw new WebSearchUnavailable(INVALID_ANSWER)
      return { titulo: cut(textOf(answer.title), TITLE_CHARACTERS), url: url.href, contenido: cut(answer.content, CONTENT_CHARACTERS) }
    },
  }
}
