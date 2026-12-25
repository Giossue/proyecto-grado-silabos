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

  it("responde con lo que decía el documento al firmarse, aunque después cambien la letra o los nombres", async () => {
    const db = dbReturning([])
    await publicSignature(db, "408a0a40cba349c690b4")
    const query = db.$queryRaw.mock.calls[0]![0] as { text: string; values: unknown[] }
    expect(query.text.replace(/\s+/g, " ")).toContain("inner join revisiones_silabo revision on revision.revision_silabo_id = firma.revision_silabo_id")
    expect(query.text.match(/coalesce\(revision\.contenido_enviado #>> \$\d+::text\[\]/g)).toHaveLength(4)
    expect(query.values).toEqual(expect.arrayContaining([["academic_context", "parallel", "code"], ["academic_context", "subject", "name"], ["academic_context", "subject", "code"], ["academic_context", "career", "name"]]))
  })
})
