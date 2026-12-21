// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import type { TextChunk } from "./supportDocumentChunks"
import { extractSupportDocumentText, type SupportDocumentTextDeps, type TextSource } from "./supportDocumentText"

describe("extracting the text of a support document", () => {
  const world = (source: TextSource | null) => {
    const saved: { documentId: string; originalId: string; chunks: TextChunk[] }[] = []
    const outlined: string[] = []
    const embedded: string[] = []
    let ids = 0
    const deps: SupportDocumentTextDeps = {
      store: {
        source: async () => source,
        replaceChunks: async (documentId, originalId, chunks, newId) => {
          newId()
          saved.push({ documentId, originalId, chunks })
          return true
        },
      },
      storage: { get: vi.fn(async () => Buffer.from("%PDF")) } as unknown as SupportDocumentTextDeps["storage"],
      readPdf: vi.fn(async () => ({ pages: ["Primera página", "Segunda página"], ocrFailed: [] })),
      newId: () => `id-${++ids}`,
      dispatchOutline: async (documentId, originalId) => void outlined.push(`${documentId}:${originalId}`),
      dispatchVectors: async (documentId, originalId) => void embedded.push(`${documentId}:${originalId}`),
      warn: vi.fn(),
    }
    return { deps, saved, outlined, embedded }
  }

  it("reads the PDF of the document and saves its chunks for that original", async () => {
    const { deps, saved } = world({ originalId: "o-1", pdf: { disk: "private", path: "documentos-apoyo/c/d/original.pdf" } })

    await extractSupportDocumentText("d-1", deps)

    expect(deps.storage.get).toHaveBeenCalledWith("private", "documentos-apoyo/c/d/original.pdf")
    expect(saved).toEqual([
      {
        documentId: "d-1",
        originalId: "o-1",
        chunks: [
          { page: 1, position: 1, section: "", text: "Primera página" },
          { page: 2, position: 2, section: "", text: "Segunda página" },
        ],
      },
    ])
  })

  it("queues the vectors and the index of the document once its chunks are saved for that file", async () => {
    const { deps, outlined, embedded } = world({ originalId: "o-1", pdf: { disk: "private", path: "x.pdf" } })

    await extractSupportDocumentText("d-1", deps)

    expect(outlined).toEqual(["d-1:o-1"])
    expect(embedded).toEqual(["d-1:o-1"])
  })

  it("does not queue the index when nothing was read or the file changed before saving", async () => {
    const empty = world({ originalId: "o-1", pdf: null })
    await extractSupportDocumentText("d-1", empty.deps)
    expect(empty.outlined).toEqual([])

    const replaced = world({ originalId: "o-1", pdf: { disk: "private", path: "x.pdf" } })
    replaced.deps.store.replaceChunks = async () => false
    await extractSupportDocumentText("d-1", replaced.deps)
    expect(replaced.outlined).toEqual([])
    expect(replaced.embedded).toEqual([])
  })

  it("keeps the text saved and only warns when the index cannot be queued", async () => {
    const { deps, saved } = world({ originalId: "o-1", pdf: { disk: "private", path: "x.pdf" } })
    deps.dispatchOutline = async () => Promise.reject(new Error("Redis no responde"))

    await expect(extractSupportDocumentText("d-1", deps)).resolves.toBeUndefined()

    expect(saved).toHaveLength(1)
    expect(deps.warn).toHaveBeenCalledWith("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: "d-1", error: "Redis no responde" })
  })

  it("still queues the index when the vectors cannot be queued", async () => {
    const { deps, outlined } = world({ originalId: "o-1", pdf: { disk: "private", path: "x.pdf" } })
    deps.dispatchVectors = async () => Promise.reject(new Error("Redis no responde"))

    await extractSupportDocumentText("d-1", deps)

    expect(outlined).toEqual(["d-1:o-1"])
    expect(deps.warn).toHaveBeenCalledWith("No se pudieron encolar los vectores del documento de apoyo.", { documento_apoyo_id: "d-1", error: "Redis no responde" })
  })

  it("does nothing while the view is not ready, and clears the chunks of a document without a PDF", async () => {
    const pending = world(null)
    await extractSupportDocumentText("d-1", pending.deps)
    expect(pending.saved).toEqual([])
    expect(pending.deps.readPdf).not.toHaveBeenCalled()

    const without = world({ originalId: "o-1", pdf: null })
    await extractSupportDocumentText("d-1", without.deps)
    expect(without.saved).toEqual([{ documentId: "d-1", originalId: "o-1", chunks: [] }])
  })

  it("warns about the pages OCR could not read", async () => {
    const { deps } = world({ originalId: "o-1", pdf: { disk: "private", path: "x.pdf" } })
    deps.readPdf = async () => ({ pages: ["Texto suficiente para no leer con OCR."], ocrFailed: [3, 4] })

    await extractSupportDocumentText("d-1", deps)

    expect(deps.warn).toHaveBeenCalledWith("No se pudo leer con OCR algunas páginas del documento de apoyo.", { documento_apoyo_id: "d-1", paginas: "3,4" })
  })
})
