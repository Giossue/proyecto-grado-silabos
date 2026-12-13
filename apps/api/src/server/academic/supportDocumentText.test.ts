// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { chunksOf, CHUNK_CHARACTERS, extractSupportDocumentText, type SupportDocumentTextDeps, type TextChunk, type TextSource } from "./supportDocumentText"

describe("splitting pages into chunks", () => {
  it("keeps the page of each chunk, tidies spaces and skips empty pages", () => {
    expect(chunksOf(["  Unidad   1\r\n\r\n\r\nSistemas  lineales ", "   \n ", "Bibliografía básica"])).toEqual([
      { page: 1, position: 1, text: "Unidad 1\n\nSistemas lineales" },
      { page: 3, position: 2, text: "Bibliografía básica" },
    ])
  })

  it("never makes a chunk longer than the limit and keeps every word", () => {
    const sentence = "La evaluación se hace con rúbricas. "
    const page = Array.from({ length: 200 }, () => sentence).join("")
    const chunks = chunksOf([page])

    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) expect([...chunk.text].length).toBeLessThanOrEqual(CHUNK_CHARACTERS)
    expect(chunks.map((chunk) => chunk.text).join(" ").replace(/\s+/g, " ")).toBe(page.trim().replace(/\s+/g, " "))
  })

  it("cuts a paragraph without spaces or stops into pieces of the limit", () => {
    const chunks = chunksOf(["x".repeat(CHUNK_CHARACTERS * 2 + 10)])
    expect(chunks.map((chunk) => chunk.text.length)).toEqual([CHUNK_CHARACTERS, CHUNK_CHARACTERS, 10])
  })
})

describe("extracting the text of a support document", () => {
  const world = (source: TextSource | null) => {
    const saved: { documentId: string; originalId: string; chunks: TextChunk[] }[] = []
    const outlined: string[] = []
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
      readPdf: vi.fn(async () => ({ pages: ["Primera página", "Segunda página"], ocrPages: [2], ocrFailed: [] })),
      readSpreadsheet: vi.fn(async () => ["Hoja: Laboratorios\nLaboratorio de Inteligencia Artificial | 25 puestos"]),
      newId: () => `id-${++ids}`,
      dispatchOutline: async (documentId, originalId) => void outlined.push(`${documentId}:${originalId}`),
      warn: vi.fn(),
    }
    return { deps, saved, outlined }
  }

  it("reads the PDF of the document and saves its chunks for that original", async () => {
    const { deps, saved } = world({ originalId: "o-1", original: { disk: "private", path: "documentos-apoyo/c/d/original.pdf" }, pdf: { disk: "private", path: "documentos-apoyo/c/d/original.pdf" } })

    await extractSupportDocumentText("d-1", deps)

    expect(deps.storage.get).toHaveBeenCalledWith("private", "documentos-apoyo/c/d/original.pdf")
    expect(saved).toEqual([
      {
        documentId: "d-1",
        originalId: "o-1",
        chunks: [
          { page: 1, position: 1, text: "Primera página" },
          { page: 2, position: 2, text: "Segunda página" },
        ],
      },
    ])
  })

  it("queues the index of the document once its chunks are saved for that file", async () => {
    const { deps, outlined } = world({ originalId: "o-1", original: { disk: "private", path: "x.pdf" }, pdf: { disk: "private", path: "x.pdf" } })

    await extractSupportDocumentText("d-1", deps)

    expect(outlined).toEqual(["d-1:o-1"])
  })

  it("does not queue the index when nothing was read or the file changed before saving", async () => {
    const empty = world({ originalId: "o-1", original: { disk: "private", path: "x.docx" }, pdf: null })
    await extractSupportDocumentText("d-1", empty.deps)
    expect(empty.outlined).toEqual([])

    const replaced = world({ originalId: "o-1", original: { disk: "private", path: "x.pdf" }, pdf: { disk: "private", path: "x.pdf" } })
    replaced.deps.store.replaceChunks = async () => false
    await extractSupportDocumentText("d-1", replaced.deps)
    expect(replaced.outlined).toEqual([])
  })

  it("keeps the text saved and only warns when the index cannot be queued", async () => {
    const { deps, saved } = world({ originalId: "o-1", original: { disk: "private", path: "x.pdf" }, pdf: { disk: "private", path: "x.pdf" } })
    deps.dispatchOutline = async () => Promise.reject(new Error("Redis no responde"))

    await expect(extractSupportDocumentText("d-1", deps)).resolves.toBeUndefined()

    expect(saved).toHaveLength(1)
    expect(deps.warn).toHaveBeenCalledWith("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: "d-1", error: "Redis no responde" })
  })

  it("does nothing while the view is not ready, and clears the chunks of a document without a PDF", async () => {
    const pending = world(null)
    await extractSupportDocumentText("d-1", pending.deps)
    expect(pending.saved).toEqual([])
    expect(pending.deps.readPdf).not.toHaveBeenCalled()

    const without = world({ originalId: "o-1", original: { disk: "private", path: "documentos-apoyo/c/d/original.docx" }, pdf: null })
    await extractSupportDocumentText("d-1", without.deps)
    expect(without.saved).toEqual([{ documentId: "d-1", originalId: "o-1", chunks: [] }])
  })

  it("warns about the pages OCR could not read", async () => {
    const { deps } = world({ originalId: "o-1", original: { disk: "private", path: "x.pdf" }, pdf: { disk: "private", path: "x.pdf" } })
    deps.readPdf = async () => ({ pages: ["Texto suficiente para no leer con OCR."], ocrPages: [], ocrFailed: [3, 4] })

    await extractSupportDocumentText("d-1", deps)

    expect(deps.warn).toHaveBeenCalledWith("No se pudo leer con OCR algunas páginas del documento de apoyo.", { documento_apoyo_id: "d-1", paginas: "3,4" })
  })

  const workbook = { originalId: "o-1", original: { disk: "private", path: "d/original.xlsx" }, pdf: { disk: "private", path: "d/vista.pdf" } }

  it("reads the cells of an .xlsx workbook instead of its PDF view, which can cut long cells", async () => {
    const { deps, saved } = world(workbook)

    await extractSupportDocumentText("d-1", deps)

    expect(deps.storage.get).toHaveBeenCalledWith("private", "d/original.xlsx")
    expect(deps.readPdf).not.toHaveBeenCalled()
    expect(saved[0].chunks).toEqual([{ page: 1, position: 1, text: "Hoja: Laboratorios\nLaboratorio de Inteligencia Artificial | 25 puestos" }])
  })

  it("falls back to the PDF view when the workbook cannot be read", async () => {
    const { deps, saved } = world(workbook)
    deps.readSpreadsheet = async () => Promise.reject(new Error("libro dañado"))

    await extractSupportDocumentText("d-1", deps)

    expect(deps.warn).toHaveBeenCalledWith("No se pudo leer el libro de Excel; se usa su vista en PDF.", { documento_apoyo_id: "d-1", error: "libro dañado" })
    expect(saved[0].chunks.map((chunk) => chunk.text)).toEqual(["Primera página", "Segunda página"])
  })
})
