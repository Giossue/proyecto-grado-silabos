import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { authoredBySql } from "./syllabusSql"
import { createTeacherSyllabusRepository } from "./teacherSyllabusQueries"

const TEACHER = "0195e7a0-0000-7000-8000-0000000000a1"
const CAREER = "0195e7a0-0000-7000-8000-0000000000c1"

function recordingDb() {
  const queries: Prisma.Sql[] = []
  const db = {
    $queryRaw: async (query: Prisma.Sql) => {
      queries.push(query)
      return []
    },
  }
  return { db: db as unknown as Db, queries }
}

const text = (query: Prisma.Sql) => query.text.replace(/\s+/g, " ").replace(/\$\d+/g, "$").trim()

describe("teacher syllabus queries", () => {
  it("lists in the history only the past syllabi the teacher wrote or sent, with the same authorship rule as copying", async () => {
    const { db, queries } = recordingDb()
    await createTeacherSyllabusRepository(db).past(TEACHER, CAREER)

    expect(queries).toHaveLength(1)
    const history = text(queries[0])
    expect(history).toContain(text(authoredBySql(TEACHER)))
    expect(queries[0].values.filter((value) => value === TEACHER)).toHaveLength(2)
  })

  it("a teacher who got the parallel after another teacher started the draft does not see that unsent draft in the history", async () => {
    const { db, queries } = recordingDb()
    await createTeacherSyllabusRepository(db).past(TEACHER, null)

    const history = text(queries[0])
    expect(history).toContain("greatest(asignacion.asignado_en, date_trunc('second', asignacion.actualizado_en)) <= silabos.iniciado_en")
    expect(history).not.toContain("not exists (select 1 from revisiones_silabo cualquiera")
    expect(history).not.toContain("enviada.enviado_por")
  })
})
