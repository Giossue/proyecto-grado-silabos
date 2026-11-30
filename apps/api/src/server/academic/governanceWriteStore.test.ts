import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { governanceWriteTx } from "./governanceWriteStore"

function recordingDatabase() {
  const statements: { text: string; values: unknown[] }[] = []
  const run = async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)
    statements.push({ text: sql.text, values: sql.values })
    return []
  }
  return { db: { $queryRaw: run, $executeRaw: run } as unknown as Db, statements }
}

const FACULTY = "01a1c5ba-10b4-7129-925f-c28a9489323c"

describe("governanceWriteTx career creation", () => {
  it("creates the career alone, without any malla: its coordination creates the first one", async () => {
    const { db, statements } = recordingDatabase()
    await governanceWriteTx(db, () => undefined, 0).createCareer({ facultyId: FACULTY, code: "SW", name: "Software" })
    expect(statements).toHaveLength(1)
    expect(statements[0].text).toContain("insert into carreras")
    expect(statements[0].text).not.toContain("mallas")
    expect(statements[0].text).not.toContain("numero_ciclos")
  })
})

describe("governanceWriteTx faculty creation", () => {
  it("creates the faculty without writing the unused Koha libraries column", async () => {
    const { db, statements } = recordingDatabase()
    await governanceWriteTx(db, () => undefined, 0).createFaculty({ name: "Facultad de Salud" })
    expect(statements).toHaveLength(1)
    expect(statements[0].text).toContain("insert into facultades")
    expect(statements[0].text).not.toContain("bibliotecas_koha_facultad")
    expect(statements[0].values).toContain("Facultad de Salud")
  })
})
