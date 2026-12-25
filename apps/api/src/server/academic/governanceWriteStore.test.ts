import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { governanceWriteTx } from "./governanceWriteStore"

function recordingDatabase(answer: (text: string) => unknown[] = () => []) {
  const statements: { text: string; values: unknown[] }[] = []
  const run = async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)
    statements.push({ text: sql.text, values: sql.values })
    return answer(sql.text)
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
  it("creates the faculty with its name", async () => {
    const { db, statements } = recordingDatabase()
    await governanceWriteTx(db, () => undefined, 0).createFaculty({ name: "Facultad de Salud" })
    expect(statements).toHaveLength(1)
    expect(statements[0].text).toContain("insert into facultades")
    expect(statements[0].values).toContain("Facultad de Salud")
  })
})

describe("governanceWriteTx career deactivation", () => {
  it("retires the roles of the career without closing the session of anybody", async () => {
    const assignment = { id: "01a1c5ba-0000-7000-8000-0000000000a1", user_id: "01a1c5ba-0000-7000-8000-0000000000b1" }
    const { db, statements } = recordingDatabase((text) => (text.includes("for update") && text.includes("asignaciones_rol.carrera_id") ? [assignment] : []))
    expect(await governanceWriteTx(db, () => undefined, 0).retireCareerUsers(FACULTY)).toBe(1)
    expect(statements.some(({ text }) => text.includes("update asignaciones_rol set asignacion_rol_activa = false"))).toBe(true)
    expect(statements.some(({ text }) => text.includes("sesiones_usuario"))).toBe(false)
  })
})
