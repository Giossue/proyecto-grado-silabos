// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { rehearsalReadsOn } from "./template-rehearsal.repository"

const PROCESS = "5c5c5c5c-0000-4000-8000-000000000001"
const SYLLABUS = "5a5a5a5a-0000-4000-8000-000000000001"

describe("los sílabos que considera el aviso previo", () => {
  it("son todos los de las carreras abiertas del proceso, los mismos que se ajustan al reanudar, leídos sin bloquear", async () => {
    const statements: { text: string; values: unknown[] }[] = []
    const db = {
      $queryRaw: async (query: Prisma.Sql) => {
        statements.push({ text: query.text.replace(/\s+/g, " ").trim(), values: query.values })
        return [{ id: SYLLABUS, convocation_id: "c", parallel_id: "p", state: "sin_iniciar", context: "{}", started: false, version: 0, answers: "{}", career_id: "k", career: "Software" }]
      },
    } as unknown as Db

    expect(await rehearsalReadsOn(db).syllabi(PROCESS)).toEqual([{ id: SYLLABUS, state: "sin_iniciar", career: "Software" }])
    expect(statements).toHaveLength(1)
    expect(statements[0]!.text).toContain("convocatoria.convocatoria_universidad_id = $1::uuid and convocatoria.estado_convocatoria_carrera = 'abierto'")
    expect(statements[0]!.text).not.toContain("for update")
    expect(statements[0]!.values).toEqual([PROCESS])
  })
})
