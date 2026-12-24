// @vitest-environment node
import { describe, expect, it } from "vitest"
import { aiConfig, type AiConfig } from "./config"
import type { HttpDeps } from "./gateway"
import { WebPageRefused, WebSearchUnavailable, webSearchOn } from "./webSearch"

const KEY = "clave-secreta-0000000000009f1d"
const CONFIG: AiConfig = aiConfig({ AI_API_KEY: KEY, AI_TIMEOUT: "20" })
const SITES = ["scielo.org", "redalyc.org"]

type Call = { url: string; init: RequestInit }

function fakeHttp(answer: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = []
  const deps: HttpDeps = {
    fetch: async (url, init) => {
      const call = { url, init }
      calls.push(call)
      return answer(call)
    },
    sleep: async () => undefined,
  }
  return { deps, calls }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
const bodyOf = (call: Call) => JSON.parse(String(call.init.body)) as Record<string, unknown>
const hit = (url: string, extra: Record<string, unknown> = {}) => ({ title: `Título de ${url}`, url, snippet: "Fragmento", summary: "Resumen", site_name: "Sitio", ...extra })

function client(answer: (call: Call) => Response | Promise<Response>, sites: readonly string[] = SITES, config: AiConfig = CONFIG) {
  const http = fakeHttp(answer)
  const search = webSearchOn(config, sites, http.deps)
  if (search === null) throw new Error("expected a web search client")
  return { search, calls: http.calls }
}

async function failure(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error("expected a failure")
}

describe("webSearchOn", () => {
  it("is not offered without pages, without DeepSeek or without its address and key", () => {
    const deps = fakeHttp(() => json({})).deps
    expect(webSearchOn(CONFIG, [], deps)).toBeNull()
    expect(webSearchOn(CONFIG, ["localhost", "mala"], deps)).toBeNull()
    expect(webSearchOn({ ...CONFIG, driver: "baseline" }, SITES, deps)).toBeNull()
    expect(webSearchOn({ ...CONFIG, apiKey: "  " }, SITES, deps)).toBeNull()
  })

  it("keeps the normalized list of pages it searches in", () => {
    expect(webSearchOn(CONFIG, ["https://www.SciELO.org/x", "redalyc.org", "scielo.org"], fakeHttp(() => json({})).deps)?.sites).toEqual(["scielo.org", "redalyc.org"])
  })
})

describe("search", () => {
  it("asks the Search API of the provider once per listed page, because it finds nothing with «site:a OR site:b»", async () => {
    const { search, calls } = client(() => json({ results: [] }))

    expect(await search.search("  temas de ética profesional ")).toEqual([])
    expect(calls).toHaveLength(2)
    expect(calls.map((call) => call.url)).toEqual(["https://api.deepseek.com/v1/tools/search", "https://api.deepseek.com/v1/tools/search"])
    expect(calls.map(bodyOf)).toEqual([
      { query: "temas de ética profesional site:scielo.org", count: 10 },
      { query: "temas de ética profesional site:redalyc.org", count: 10 },
    ])
    expect(calls[0].init.method).toBe("POST")
    expect(calls[0].init.redirect).toBe("manual")
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal)
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`)
  })

  it("keeps only https results whose host is a listed page or one of its subdomains", async () => {
    const { search } = client((call) =>
      json(String(bodyOf(call).query).endsWith("site:redalyc.org") ? { results: [] } : {
        results: [
          hit("https://www.scielo.org/a"),
          hit("https://evilscielo.org/b"),
          hit("http://scielo.org/c"),
          hit("https://scielo.org.evil.com/d"),
          hit("no es una dirección"),
          { title: "Sin dirección" },
          "texto suelto",
          hit("https://revistas.redalyc.org/e"),
        ],
      }),
    )

    expect((await search.search("ética")).map((item) => item.url)).toEqual(["https://www.scielo.org/a", "https://revistas.redalyc.org/e"])
  })

  it("returns at most five results with the title, the address and the summary, cut to their limits", async () => {
    const results = [
      hit("https://scielo.org/1", { title: "T".repeat(400), summary: "R".repeat(2000) }),
      hit("https://scielo.org/2", { summary: "" }),
      ...Array.from({ length: 5 }, (_, index) => hit(`https://scielo.org/${index + 3}`)),
    ]
    const { search } = client((call) => json({ results: String(bodyOf(call).query).endsWith("site:scielo.org") ? results : [] }))

    const found = await search.search("ética")
    expect(found).toHaveLength(5)
    expect(found[0]).toEqual({ titulo: "T".repeat(300), url: "https://scielo.org/1", resumen: "R".repeat(600) })
    expect(found[1]).toEqual({ titulo: "Título de https://scielo.org/2", url: "https://scielo.org/2", resumen: "Fragmento" })
  })

  it("takes the results of each page in turn, drops repeated addresses and keeps the pages that answered", async () => {
    const answers: Record<string, () => Response> = {
      "site:scielo.org": () => json({ results: [hit("https://scielo.org/1"), hit("https://scielo.org/2"), hit("https://revistas.redalyc.org/x")] }),
      "site:redalyc.org": () => json({ results: [hit("https://revistas.redalyc.org/x"), hit("https://www.redalyc.org/y")] }),
      "site:dialnet.unirioja.es": () => json({ error: "ocupado" }, 503),
    }
    const { search } = client((call) => answers[String(bodyOf(call).query).split(" ").at(-1)!]!(), ["scielo.org", "redalyc.org", "dialnet.unirioja.es"])

    expect((await search.search("ética")).map((item) => item.url)).toEqual([
      "https://scielo.org/1",
      "https://revistas.redalyc.org/x",
      "https://scielo.org/2",
      "https://www.redalyc.org/y",
    ])
  })

  it("says how many searches were charged: one per page that brought results", async () => {
    const answers: Record<string, () => Response> = {
      "site:scielo.org": () => json({ results: [hit("https://scielo.org/1")] }),
      "site:redalyc.org": () => json({ results: [] }),
      "site:dialnet.unirioja.es": () => json({ error: "caído" }, 500),
    }
    const { search } = client((call) => answers[String(bodyOf(call).query).split(" ").at(-1)!]!(), ["scielo.org", "redalyc.org", "dialnet.unirioja.es"])
    const charged: number[] = []

    await search.search("ética", (requests) => charged.push(requests))
    expect(charged).toEqual([1])
  })

  it("does not call the provider for an empty query", async () => {
    const { search, calls } = client(() => json({ results: [] }))

    expect(await search.search("   ")).toEqual([])
    expect(calls).toEqual([])
  })
})

describe("read", () => {
  it("refuses an address that is not https or is outside the list, without calling the provider", async () => {
    const { search, calls } = client(() => json({ title: "x", content: "y" }))

    for (const url of ["http://scielo.org/a", "https://evilscielo.org/a", "https://google.com", "no es una dirección", "ftp://scielo.org/a"]) {
      expect(await failure(search.read(url)), url).toBeInstanceOf(WebPageRefused)
    }
    expect(calls).toEqual([])
  })

  it("reads a listed page with the Fetch API and cuts its content", async () => {
    const { search, calls } = client(() => json({ title: "Ética en la docencia", content: `# Ética\n${"c".repeat(9000)}` }))

    const charged: number[] = []
    const page = await search.read("https://www.scielo.org/articulo?id=1", (requests) => charged.push(requests))
    expect(charged).toEqual([1])
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe("https://api.deepseek.com/v1/tools/fetch")
    expect(bodyOf(calls[0])).toEqual({ url: "https://www.scielo.org/articulo?id=1" })
    expect(calls[0].init.redirect).toBe("manual")
    expect(page.titulo).toBe("Ética en la docencia")
    expect(page.url).toBe("https://www.scielo.org/articulo?id=1")
    expect([...page.contenido]).toHaveLength(8000)
    expect(page.contenido.startsWith("# Ética\n")).toBe(true)
  })
})

describe("failures", () => {
  const failing: [string, () => Response | Promise<Response>][] = [
    ["a network failure", () => Promise.reject(new TypeError("fetch failed"))],
    ["an error status", () => json({ error: "sin saldo" }, 402)],
    ["a redirect", () => new Response(null, { status: 302, headers: { location: "https://otro.example/" } })],
    ["an invalid body", () => new Response("<html>", { status: 200 })],
    ["a body that is not the expected shape", () => json({ results: "nada", content: 5 })],
    ["a body over 1 MB", () => new Response(JSON.stringify({ results: [], content: "x".repeat(1_100_000) }), { status: 200 })],
  ]

  it.each(failing)("turns %s into WebSearchUnavailable after one attempt per page, without the key in the message", async (_, answer) => {
    const { search, calls } = client(answer)

    for (const attempt of [search.search("ética"), search.read("https://scielo.org/a")]) {
      const error = await failure(attempt)
      expect(error).toBeInstanceOf(WebSearchUnavailable)
      expect(String((error as Error).message)).not.toContain(KEY)
    }
    expect(calls).toHaveLength(SITES.length + 1)
  })
})
