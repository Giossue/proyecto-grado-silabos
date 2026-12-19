import { describe, expect, it, vi } from "vitest"
import type { Db } from "../../prisma/db"
import { publicSignature } from "./signatureVerification"

const dbReturning = (rows: unknown[]) => ({ $queryRaw: vi.fn().mockResolvedValue(rows) }) as unknown as Db & { $queryRaw: ReturnType<typeof vi.fn> }

describe("publicSignature", () => {
  it.each(["", "abc", "408A0A40CBA349C690B4", "408a0a40cba349c690b4ff", "408a0a40cba349c690b;"])("rechaza el código «%s» sin consultar la base", async (code) => {
    const db = dbReturning([])

    expect(await publicSignature(db, code)).toBeNull()
    expect(db.$queryRaw).not.toHaveBeenCalled()
  })

  it("devuelve null cuando no hay una firma con ese código", async () => {
    expect(await publicSignature(dbReturning([]), "408a0a40cba349c690b4")).toBeNull()
  })

  it("devuelve la firma encontrada", async () => {
    const row = { code: "408a0a40cba349c690b4", role: "docente", holder: "Ana" }

    expect(await publicSignature(dbReturning([row]), "408a0a40cba349c690b4")).toEqual(row)
  })
})
