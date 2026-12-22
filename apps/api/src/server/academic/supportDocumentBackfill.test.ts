// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { queueDocuments } from "./supportDocumentBackfill"

describe("volver a encolar documentos", () => {
  it("sigue con los demás cuando uno falla y dice cuántos quedaron fuera", async () => {
    const warn = vi.fn()
    const dispatch = vi.fn().mockRejectedValueOnce(new Error("Redis")).mockResolvedValueOnce("ok")

    const report = await queueDocuments([{ documentId: "d-1", originalId: "o-1" }, { documentId: "d-2", originalId: "o-2" }], dispatch, warn)

    expect(report).toEqual({ pending: 2, dispatched: 1, failed: 1 })
    expect(dispatch).toHaveBeenLastCalledWith("d-2", "o-2")
    expect(warn).toHaveBeenCalledWith("No se pudo encolar un documento de apoyo.", { documento_apoyo_id: "d-1", error: "Redis" })
  })
})
