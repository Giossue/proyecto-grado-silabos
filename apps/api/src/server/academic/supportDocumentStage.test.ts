// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import type { JobTurn } from "../queue/dispatch"
import { supportDocumentStages, type StagedDocument, type SupportDocumentStage } from "./supportDocumentStage"

const document = (over: Partial<StagedDocument> = {}): StagedDocument => ({ id: "d-1", originalId: "o-1", view: "lista", indexed: false, ...over })

function stagesWith({ view = "gone", outline = "gone", reader = true }: { view?: JobTurn; outline?: JobTurn; reader?: boolean } = {}) {
  const deps = { viewTurn: vi.fn(async () => view), outlineTurn: vi.fn(async () => outline), readerReady: vi.fn(async () => reader) }
  return { deps, stages: supportDocumentStages(deps) }
}

describe("supportDocumentStages", () => {
  it.each<[string, Partial<StagedDocument>, Parameters<typeof stagesWith>[0], SupportDocumentStage]>([
    ["a Word waiting for its view", { view: "pendiente" }, { view: "waiting" }, "en_cola"],
    ["a Word being turned into PDF", { view: "pendiente" }, { view: "running" }, "preparando_vista"],
    ["a Word whose job is about to be queued", { view: "pendiente" }, { view: "gone" }, "en_cola"],
    ["a Word that could not be turned into PDF", { view: "sin_vista" }, {}, "sin_vista"],
    ["a PDF waiting for the assistant", {}, { outline: "waiting" }, "en_cola_lectura"],
    ["a PDF the assistant is reading", {}, { outline: "running" }, "leyendo"],
    ["a PDF whose card failed", {}, { outline: "gone" }, "sin_lectura"],
    ["a PDF with its card", { indexed: true }, { outline: "running" }, "listo"],
    ["a PDF without an AI that can read it", {}, { outline: "gone", reader: false }, "listo"],
  ])("tells the step of %s", async (_case, over, turns, expected) => {
    expect(await stagesWith(turns).stages([document(over)])).toEqual([expected])
  })

  it("asks the queue by document and file, and only for what is still underway", async () => {
    const { deps, stages } = stagesWith({ view: "waiting", outline: "running" })

    expect(await stages([document({ indexed: true }), document({ id: "d-2", originalId: "o-2", view: "pendiente" }), document({ id: "d-3", originalId: "o-3" }), document({ id: "d-4", view: "sin_vista" })])).toEqual(["listo", "en_cola", "leyendo", "sin_vista"])
    expect(deps.viewTurn.mock.calls).toEqual([["d-2", "o-2"]])
    expect(deps.outlineTurn.mock.calls).toEqual([["d-3", "o-3"]])
    expect(deps.readerReady).toHaveBeenCalledTimes(1)
  })

  it("asks nothing when every document is done", async () => {
    const { deps, stages } = stagesWith()

    expect(await stages([document({ indexed: true }), document({ view: "sin_vista" })])).toEqual(["listo", "sin_vista"])
    expect(await stages([])).toEqual([])
    expect(deps.viewTurn).not.toHaveBeenCalled()
    expect(deps.outlineTurn).not.toHaveBeenCalled()
    expect(deps.readerReady).not.toHaveBeenCalled()
  })
})
