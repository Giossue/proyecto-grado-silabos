// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { embedSupportDocument, queueMissingVectors, type SupportDocumentVectorDeps, type VectorlessChunk } from "./supportDocumentVectors"

const sizes = async (texts: string[]) => texts.map((text) => [text.length])

function world(chunks: VectorlessChunk[]) {
  const saved = new Map<string, number[]>()
  const deps: SupportDocumentVectorDeps = {
    store: {
      pending: async () => chunks.filter((chunk) => !saved.has(chunk.id)),
      save: async (rows) => rows.forEach((row) => saved.set(row.id, row.vector)),
      missing: async () => [],
    },
    enabled: () => true,
    embed: vi.fn(sizes),
  }
  return { deps, saved }
}

describe("los vectores de un documento de apoyo", () => {
  it("se calculan sobre el texto sin etiquetas y se guardan con su trozo", async () => {
    const { deps, saved } = world([
      { id: "f-1", text: "Asistencia" },
      { id: "f-2", text: "<table><tr><td>ACD</td><td>48</td></tr></table>" },
    ])

    await embedSupportDocument("d-1", "o-1", deps)

    expect(deps.embed).toHaveBeenCalledWith(["Asistencia", "ACD 48"])
    expect([...saved]).toEqual([["f-1", [10]], ["f-2", [6]]])
  })

  it("si el servicio falla a la mitad, lo guardado queda y el reintento sigue con lo que falta", async () => {
    const { deps, saved } = world(Array.from({ length: 20 }, (_, index) => ({ id: `f-${index}`, text: "x" })))
    deps.embed = vi.fn().mockImplementationOnce(sizes).mockRejectedValueOnce(new Error("caído"))
    await expect(embedSupportDocument("d-1", "o-1", deps)).rejects.toThrow("caído")
    expect(saved.size).toBe(16)

    deps.embed = vi.fn(sizes)
    await embedSupportDocument("d-1", "o-1", deps)

    expect(deps.embed).toHaveBeenCalledTimes(1)
    expect(vi.mocked(deps.embed).mock.calls[0][0]).toHaveLength(4)
    expect(saved.size).toBe(20)
  })

  it("no hace nada sin servicio de embeddings", async () => {
    const { deps, saved } = world([{ id: "f-1", text: "x" }])
    deps.enabled = () => false
    await embedSupportDocument("d-1", "o-1", deps)
    expect(saved.size).toBe(0)
  })
})

describe("los documentos sin vectores", () => {
  const missing = [{ documentId: "d-1", originalId: "o-1" }, { documentId: "d-2", originalId: "o-2" }]

  it("se vuelven a encolar y uno que falla no detiene a los demás", async () => {
    const warn = vi.fn()
    const dispatch = vi.fn().mockRejectedValueOnce(new Error("Redis")).mockResolvedValueOnce("ok")
    expect(await queueMissingVectors({ store: { missing: async () => missing }, enabled: () => true, dispatch, warn })).toEqual({ available: true, pending: 2, dispatched: 1, failed: 1 })
    expect(dispatch).toHaveBeenLastCalledWith("d-2", "o-2")
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it("solo se cuentan cuando no hay servicio", async () => {
    const dispatch = vi.fn()
    expect(await queueMissingVectors({ store: { missing: async () => missing }, enabled: () => false, dispatch, warn: vi.fn() })).toEqual({ available: false, pending: 2, dispatched: 0, failed: 0 })
    expect(dispatch).not.toHaveBeenCalled()
  })
})
