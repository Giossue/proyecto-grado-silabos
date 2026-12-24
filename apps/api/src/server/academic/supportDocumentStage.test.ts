// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import type { JobTurn } from "../queue/dispatch"
import { supportDocumentStages, type SupportDocumentStage } from "./supportDocumentStage"

const document = (id = "d-1", indexed = false) => ({ id, originalId: `o-${id}`, indexed })

function stagesWith(outline: JobTurn, reader = true) {
  const deps = { outlineTurn: vi.fn(async () => outline), readerReady: vi.fn(async () => reader) }
  return { deps, stages: supportDocumentStages(deps) }
}

describe("supportDocumentStages", () => {
  it.each<[string, boolean, JobTurn, boolean, SupportDocumentStage]>([
    ["waits for the assistant", false, "waiting", true, "en_cola"],
    ["is being read", false, "running", true, "leyendo"],
    ["could not be read", false, "gone", true, "sin_lectura"],
    ["has its card", true, "running", true, "listo"],
    ["has no AI that can read it", false, "gone", false, "listo"],
  ])("tells when a document %s", async (_case, indexed, turn, reader, expected) => {
    expect(await stagesWith(turn, reader).stages([document("d-1", indexed)])).toEqual([expected])
  })

  it("asks the queue by document and file, and only for what is still underway", async () => {
    const { deps, stages } = stagesWith("running")

    expect(await stages([document("d-1", true), document("d-2"), document("d-3")])).toEqual(["listo", "leyendo", "leyendo"])
    expect(deps.outlineTurn.mock.calls).toEqual([["d-2", "o-d-2"], ["d-3", "o-d-3"]])
    expect(deps.readerReady).toHaveBeenCalledTimes(1)
  })

  it("asks nothing when every document is done", async () => {
    const { deps, stages } = stagesWith("gone")

    expect(await stages([document("d-1", true)])).toEqual(["listo"])
    expect(await stages([])).toEqual([])
    expect(deps.outlineTurn).not.toHaveBeenCalled()
    expect(deps.readerReady).not.toHaveBeenCalled()
  })
})
