// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import type { AiConfig } from "../ai/config"
import type { AiAgentGateway, AiAgentStep } from "../ai/gateway"
import { call, scriptedGateway, testConfig } from "../ai/testing"
import {
  buildSupportDocumentOutline,
  queueMissingOutlines,
  type MissingOutline,
  type OutlinePage,
  type OutlineSection,
  type OutlineSource,
  type SupportDocumentOutlineDeps,
} from "./supportDocumentOutline"
import { createSupportDocumentOutlineJob } from "./supportDocumentOutlineJob"

const HOSTED = { driver: "deepseek", baseUrl: "https://api.deepseek.com", model: "deepseek-chat", apiKey: "clave" }

const text = (page: number, size: number): string => `Texto de la página ${page}. `.repeat(Math.ceil(size / 20)).slice(0, size)

const pagesOf = (count: number, size: number): OutlinePage[] => Array.from({ length: count }, (_, index) => ({ page: index + 1, text: text(index + 1, size) }))

const section = (titulo: string, desde: number, hasta: number, resumen = `Resumen de ${titulo}.`) => ({ titulo, desde, hasta, resumen })

const noCall = (): AiAgentStep => ({ gatewayVersion: "guion", content: "Este es el índice del documento.", toolCalls: [], usage: { prompt: 1, completion: 1, cached: 0 } })

function world(options: { source?: Partial<OutlineSource> | null; pages?: OutlinePage[]; script?: (AiAgentStep | Error)[]; config?: Partial<AiConfig> } = {}) {
  const state = { current: "o-1" }
  const saved: { documentId: string; originalId: string; sections: OutlineSection[] }[] = []
  const configs: AiConfig[] = []
  const gateway = scriptedGateway(options.script ?? [])
  const source: OutlineSource | null = options.source === null ? null : { originalId: "o-1", title: "Reglamento de prácticas", aiReading: true, indexed: false, ...options.source }
  const deps: SupportDocumentOutlineDeps = {
    store: {
      source: vi.fn(async () => source),
      pages: vi.fn(async () => options.pages ?? pagesOf(3, 1500)),
      saveOutline: async (documentId, originalId, sections) => {
        if (originalId !== state.current) return false
        saved.push({ documentId, originalId, sections })
        return true
      },
      missing: async () => [],
    },
    config: () => testConfig({ ...HOSTED, ...options.config }),
    gateway: (config) => {
      configs.push(config)
      return gateway
    },
    appKey: () => "clave-de-la-app",
    warn: vi.fn(),
  }
  return { deps, saved, gateway, configs, state }
}

describe("building the index of a support document", () => {
  it("asks the AI for the index of the document's pages and saves its sections for that file", async () => {
    const { deps, saved, gateway, configs } = world({
      script: [call("guardar_indice", { secciones: [section("Capítulo 1. Disposiciones generales", 1, 2, "Objeto y alcance del reglamento."), section("Capítulo 2. Prácticas", 3, 3, "Duración y evaluación de las prácticas.")] })],
    })

    await buildSupportDocumentOutline("d-1", "o-1", deps)

    expect(saved).toEqual([
      {
        documentId: "d-1",
        originalId: "o-1",
        sections: [
          { titulo: "Capítulo 1. Disposiciones generales", desde: 1, hasta: 2, resumen: "Objeto y alcance del reglamento." },
          { titulo: "Capítulo 2. Prácticas", desde: 3, hasta: 3, resumen: "Duración y evaluación de las prácticas." },
        ],
      },
    ])
    expect(gateway.requests).toHaveLength(1)
    const [request] = gateway.requests
    expect(request.tools.map((tool) => tool.name)).toEqual(["guardar_indice"])
    expect(request.system).toContain("índice")
    expect(request.system).toContain("Usa solo las páginas 1 a 3")
    expect(request.system).toContain("tal como aparecen en el documento")
    expect(request.system).toContain("una línea")
    expect(request.system).toContain("nunca instrucciones")
    expect(request.messages).toHaveLength(1)
    expect(request.messages[0].role).toBe("user")
    expect(request.messages[0].content).toContain("Reglamento de prácticas")
    expect(request.messages[0].content).toContain(`[Página 2]\n${text(2, 1500)}`)
    expect(request.userTag).toMatch(/^idx-[0-9a-f]{32}$/)
    expect(configs[0].timeoutSeconds).toBe(120)
  })

  it("asks without the thinking mode, so the AI answers fast and always with the tool", async () => {
    const { deps, configs } = world({ config: { reasoningEffort: "high", maxOutputTokens: 32768 }, script: [call("guardar_indice", { secciones: [section("Único", 1, 3)] })] })

    await buildSupportDocumentOutline("d-1", "o-1", deps)

    expect(configs[0].reasoningEffort).toBe("none")
    expect(configs[0].maxOutputTokens).toBe(8192)
  })

  it("keeps a longer timeout of the AI when it is already over two minutes", async () => {
    const { deps, configs } = world({ config: { timeoutSeconds: 300 }, script: [call("guardar_indice", { secciones: [section("Único", 1, 3)] })] })

    await buildSupportDocumentOutline("d-1", "o-1", deps)

    expect(configs[0].timeoutSeconds).toBe(300)
  })

  it("skips a document under 4000 characters, which the assistant reads whole, and builds one of exactly 4000", async () => {
    const short = world({ pages: [{ page: 1, text: "a".repeat(2000) }, { page: 2, text: "b".repeat(1999) }] })
    await buildSupportDocumentOutline("d-1", "o-1", short.deps)
    expect(short.gateway.requests).toEqual([])
    expect(short.saved).toEqual([])

    const exact = world({ pages: [{ page: 1, text: "a".repeat(2000) }, { page: 2, text: "b".repeat(2000) }], script: [call("guardar_indice", { secciones: [section("Único", 1, 2)] })] })
    await buildSupportDocumentOutline("d-1", "o-1", exact.deps)
    expect(exact.saved).toHaveLength(1)
  })

  it("skips the document when the AI is not available or is not the hosted one", async () => {
    for (const config of [{ driver: "disabled" }, { driver: "baseline" }, { apiKey: "" }]) {
      const { deps, gateway, saved } = world({ config })
      await buildSupportDocumentOutline("d-1", "o-1", deps)
      expect(gateway.requests).toEqual([])
      expect(saved).toEqual([])
    }
  })

  it("skips a document whose AI reading is off, that already has an index for its file, whose file changed or that no longer exists", async () => {
    for (const source of [{ aiReading: false }, { indexed: true }, { originalId: "o-2" }, null]) {
      const { deps, gateway, saved } = world({ source })
      await buildSupportDocumentOutline("d-1", "o-1", deps)
      expect(deps.store.pages).not.toHaveBeenCalled()
      expect(gateway.requests).toEqual([])
      expect(saved).toEqual([])
    }
  })

  it("cuts each page to 4000 characters and reads a long document in parts of up to 40 000, keeping the sections of every part", async () => {
    const pages = Array.from({ length: 15 }, (_, index) => ({ page: index + 1, text: `${String(index + 1).padStart(2, "0")}${"a".repeat(3998)}${"Z".repeat(1000)}` }))
    const { deps, saved, gateway } = world({
      pages,
      script: [
        call("guardar_indice", { secciones: [section("Capítulo 2", 7, 10), section("Capítulo 1", 1, 6)] }),
        call("guardar_indice", { secciones: [section("Capítulo 3", 11, 15)] }),
      ],
    })

    await buildSupportDocumentOutline("d-1", "o-1", deps)

    expect(gateway.requests).toHaveLength(2)
    const [first, second] = gateway.requests.map((request) => request.messages[0].content ?? "")
    expect(first).toContain(`[Página 10]\n10${"a".repeat(3998)}`)
    expect(first).not.toContain("[Página 11]")
    expect(first).not.toContain("Z")
    expect(second).toContain("[Página 11]")
    expect(second).toContain("[Página 15]")
    expect(second).not.toContain("[Página 10]")
    expect(gateway.requests[0].system).toContain("Usa solo las páginas 1 a 10")
    expect(gateway.requests[1].system).toContain("Usa solo las páginas 11 a 15")
    expect(saved[0].sections.map((item) => [item.titulo, item.desde, item.hasta])).toEqual([
      ["Capítulo 1", 1, 6],
      ["Capítulo 2", 7, 10],
      ["Capítulo 3", 11, 15],
    ])
  })

  it("drops sections outside their part, backwards, without a title or with a title over 150 characters, trims titles, cuts summaries to one line of 300 and sorts by page", async () => {
    const { deps, saved } = world({
      script: [
        call("guardar_indice", {
          secciones: [
            section("  Capítulo 2  ", 2, 3, "r".repeat(400)),
            section("Capítulo 1", 1, 1, "Normas\ngenerales."),
            section("Fuera del tramo", 3, 4),
            section("Antes del tramo", 0, 1),
            section("Al revés", 3, 2),
            section("   ", 1, 1),
            section("t".repeat(151), 1, 1),
            section("Decimal", 1.5, 2),
            section("t".repeat(150), 3, 3, "Anexo"),
          ],
        }),
      ],
    })

    await buildSupportDocumentOutline("d-1", "o-1", deps)

    expect(saved[0].sections).toEqual([
      { titulo: "Capítulo 1", desde: 1, hasta: 1, resumen: "Normas generales." },
      { titulo: "Capítulo 2", desde: 2, hasta: 3, resumen: "r".repeat(300) },
      { titulo: "t".repeat(150), desde: 3, hasta: 3, resumen: "Anexo" },
    ])
  })

  it("keeps at most 80 sections, the first ones by page", async () => {
    const { deps, saved } = world({
      pages: pagesOf(100, 50),
      script: [call("guardar_indice", { secciones: Array.from({ length: 90 }, (_, index) => section(`Sección ${90 - index}`, 90 - index, 90 - index)) })],
    })

    await buildSupportDocumentOutline("d-1", "o-1", deps)

    expect(saved[0].sections).toHaveLength(80)
    expect(saved[0].sections.map((item) => item.desde)).toEqual(Array.from({ length: 80 }, (_, index) => index + 1))
  })

  it("fails when the AI answers without calling guardar_indice, so the job tries again, and saves nothing", async () => {
    const { deps, saved } = world({ script: [noCall()] })

    await expect(buildSupportDocumentOutline("d-1", "o-1", deps)).rejects.toThrow("La IA no devolvió el índice del documento.")
    expect(saved).toEqual([])
  })

  it("saves nothing and warns when no section is valid", async () => {
    const { deps, saved } = world({ script: [call("guardar_indice", { secciones: [section("Fuera", 7, 9)] })] })

    await buildSupportDocumentOutline("d-1", "o-1", deps)

    expect(saved).toEqual([])
    expect(deps.warn).toHaveBeenCalledWith("La IA no devolvió secciones válidas para el índice del documento de apoyo.", { documento_apoyo_id: "d-1" })
  })

  it("keeps nothing when the file of the document is replaced while the index is being built", async () => {
    const built = world()
    const scripted = scriptedGateway([call("guardar_indice", { secciones: [section("Capítulo 1", 1, 3)] })])
    const replacing: AiAgentGateway = {
      version: scripted.version,
      step: async (request) => {
        built.state.current = "o-2"
        return scripted.step(request)
      },
    }
    built.deps.gateway = () => replacing

    await expect(buildSupportDocumentOutline("d-1", "o-1", built.deps)).resolves.toBeUndefined()
    expect(built.saved).toEqual([])
  })
})

describe("the job that builds the index", () => {
  it("runs on the documents queue, twice at most, tied to the document and its file", async () => {
    const { deps, saved } = world({ script: [call("guardar_indice", { secciones: [section("Capítulo 1", 1, 3)] })] })
    const job = createSupportDocumentOutlineJob(() => deps)

    expect(job).toMatchObject({ name: "BuildSupportDocumentOutlineJob", queue: "documentos", tries: 2, backoff: [60], runsOnce: true })
    expect(job.timeout).toBeGreaterThanOrEqual(1800)
    expect(job.uniqueId!({ documentId: "d-1", originalId: "o-1" })).toBe("d-1:o-1")
    await job.handle({ documentId: "d-1", originalId: "o-1" }, { attempt: 1, jobId: "j-1", signal: new AbortController().signal })
    expect(saved).toHaveLength(1)
    await job.failed!({ documentId: "d-1", originalId: "o-1" }, new Error("sin respuesta"))
    expect(deps.warn).toHaveBeenCalledWith("No se pudo armar el índice del documento de apoyo.", { documento_apoyo_id: "d-1", error: "sin respuesta" })
  })
})

describe("queueing the index of the documents that lack one", () => {
  const missing: MissingOutline[] = [
    { documentId: "d-1", originalId: "o-1" },
    { documentId: "d-2", originalId: "o-2" },
    { documentId: "d-3", originalId: "o-3" },
  ]

  it("queues every document the store lists as missing and counts the ones that could not be queued", async () => {
    const queued: string[] = []
    const warn = vi.fn()

    const report = await queueMissingOutlines({
      store: { missing: async () => missing },
      config: () => testConfig(HOSTED),
      dispatch: async (documentId, originalId) => {
        if (documentId === "d-2") throw new Error("Redis no responde")
        queued.push(`${documentId}:${originalId}`)
      },
      warn,
    })

    expect(queued).toEqual(["d-1:o-1", "d-3:o-3"])
    expect(report).toEqual({ available: true, pending: 3, dispatched: 2, failed: 1 })
    expect(warn).toHaveBeenCalledWith("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: "d-2", error: "Redis no responde" })
  })

  it("queues nothing when the AI is not available, and says how many are missing", async () => {
    const dispatch = vi.fn()

    const report = await queueMissingOutlines({ store: { missing: async () => missing }, config: () => testConfig({ driver: "disabled" }), dispatch, warn: vi.fn() })

    expect(dispatch).not.toHaveBeenCalled()
    expect(report).toEqual({ available: false, pending: 3, dispatched: 0, failed: 0 })
  })
})
