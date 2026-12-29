import { beforeEach, describe, expect, it, vi } from "vitest"
import { api } from "@/api/client"
import { countUnapprovedSyllabi } from "@/components/domain/syllabus/unapprovedSyllabi"

vi.mock("@/api/client", () => ({ api: vi.fn() }))

describe("sílabos sin aprobar de un proceso", () => {
  beforeEach(() => vi.mocked(api).mockReset())

  it.each([
    [{ sin_iniciar: 5, borrador: 3, en_revision: 2, correccion_solicitada: 2, aprobado: 8 }, 20, 12],
    [{ sin_iniciar: 0, borrador: 0, en_revision: 0, correccion_solicitada: 0, aprobado: 4 }, 4, 0],
  ])("cuenta todo lo que no está aprobado", async (syllabi, total, expected) => {
    vi.mocked(api).mockResolvedValue({ syllabi, total })
    expect(await countUnapprovedSyllabi("p1")).toBe(expected)
    expect(api).toHaveBeenCalledWith("/admin/processes/p1/impact")
  })
})
