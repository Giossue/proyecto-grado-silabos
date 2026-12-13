import { describe, expect, it, vi } from "vitest"
import { apiBlob } from "@/api/client"
import { getReviewPdf } from "@/api/reviews"

vi.mock("@/api/client", () => ({ api: vi.fn(), apiBlob: vi.fn().mockResolvedValue(new Blob(["%PDF-"])) }))

describe("getReviewPdf", () => {
  it("pide el PDF de la revisión a Coordinación", async () => {
    await getReviewPdf("revision-7")

    expect(apiBlob).toHaveBeenCalledWith("/coordination/reviews/revision-7/pdf")
  })
})
