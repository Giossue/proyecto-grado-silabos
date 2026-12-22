// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { careerProfileBlock } from "./subjectProfile"

const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"

describe("careerProfileBlock", () => {
  const database = (rows: { processState: string; convocationState: string | null }[]) => {
    const statements: { text: string; values: unknown[] }[] = []
    const db = {
      $queryRaw: async (query: TemplateStringsArray, ...values: unknown[]) => {
        const sql = Prisma.sql(query, ...values)
        statements.push({ text: sql.text, values: sql.values })
        return rows
      },
    } as unknown as Db
    return { db, statements }
  }

  it("reads the career convocation of the most recent university process by its period", async () => {
    const { db, statements } = database([])
    await careerProfileBlock(db, CAREER)
    expect(statements[0].text).toContain("left join convocatorias_carreras convocatoria on convocatoria.convocatoria_universidad_id = proceso.convocatoria_universidad_id and convocatoria.carrera_id = $1::uuid")
    expect(statements[0].text).toMatch(/order by periodo\.fecha_inicio_periodo desc, proceso\.convocatoria_universidad_id desc\s+limit 1$/)
    expect(statements[0].values).toEqual([CAREER])
  })

  it("locks only once the process is finalized, not while Administración keeps it paused", async () => {
    const blockedBy = async (rows: { processState: string; convocationState: string | null }[]) => careerProfileBlock(database(rows).db, CAREER)
    const finalized = "El proyecto de carrera no se puede editar con el proceso de sílabos finalizado."
    expect(await blockedBy([])).toBeNull()
    expect(await blockedBy([{ processState: "en_curso", convocationState: null }])).toBeNull()
    expect(await blockedBy([{ processState: "en_curso", convocationState: "preparacion" }])).toBeNull()
    expect(await blockedBy([{ processState: "en_curso", convocationState: "en_curso" }])).toBeNull()
    expect(await blockedBy([{ processState: "pausado", convocationState: "preparacion" }])).toBeNull()
    expect(await blockedBy([{ processState: "pausado", convocationState: null }])).toBeNull()
    expect(await blockedBy([{ processState: "pausado", convocationState: "en_curso" }])).toBeNull()
    expect(await blockedBy([{ processState: "cerrado", convocationState: "cerrado" }])).toBe(finalized)
    expect(await blockedBy([{ processState: "cerrado", convocationState: null }])).toBe(finalized)
    expect(await blockedBy([{ processState: "en_curso", convocationState: "cerrado" }])).toBe(finalized)
  })
})
