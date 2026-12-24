import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { PrismaSetupRepository } from "../../modules/dashboard/setup.repository"
import { setupRepositoryOn } from "./setupQueries"

const CAREER = "0195e7a0-0000-7000-8000-000000000004"
const OPEN_MALLA = /exists \(select 1 from mallas malla_abierta where malla_abierta\.malla_id = asignaturas\.malla_id and malla_abierta\.estado_malla <> 'cerrada'\)/

function recordingDb(): { db: Db; queries: string[] } {
  const queries: string[] = []
  const query = async (raw: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
    const text = (raw instanceof Prisma.Sql ? raw : Prisma.sql(raw, ...values)).text.replace(/\s+/g, " ").trim()
    queries.push(text)
    if (text.includes("as \"withTeacher\"")) return [{ total: 2, withTeacher: 1 }]
    if (text.includes("from carreras")) return [{ subjects: 13, facultyId: null, hasLogo: false, disk: null, path: null, classification: null }]
    if (text.includes("from asignaturas")) return [{ id: "s1", withParallels: true }]
    return [{ total: 2, withTeacher: 1 }]
  }
  return { db: { $queryRaw: query } as unknown as Db, queries }
}

describe("career readiness across mallas", () => {
  it("counts the curriculum, the scheduled subjects and their parallels over every malla of the career that is not closed", async () => {
    const { db, queries } = recordingDb()
    const facts = await setupRepositoryOn(db).careerReadiness(CAREER)
    expect(facts).toMatchObject({ subjectsCount: 13, scheduledSubjectIds: ["s1"], scheduledWithParallels: 1, parallelTotal: 2, parallelsWithTeacher: 1 })
    expect(queries).toHaveLength(3)
    for (const text of queries) expect(text).toMatch(OPEN_MALLA)
    expect(queries.join(" ")).not.toMatch(/estado_malla = 'vigente'/)
  })

  it("the Nest repository answers with the same facts and the same rule", async () => {
    const { db, queries } = recordingDb()
    const facts = await new PrismaSetupRepository(db as unknown as PrismaService).careerReadiness(CAREER)
    expect(facts).toMatchObject({ subjectsCount: 13, scheduledSubjectIds: ["s1"], parallelTotal: 2 })
    for (const text of queries) expect(text).toMatch(OPEN_MALLA)
  })
})

describe("required support documents", () => {
  it.each([["a career", CAREER, false], ["the institution", null, true]] as const)("counts the ones of %s and names those not uploaded", async (_name, careerId, institutional) => {
    const asked: unknown[][] = []
    const db = { $queryRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => (asked.push(values), [{ required: 3, missing: ["Guía", "Reglamento"] }]) } as unknown as Db
    expect(await setupRepositoryOn(db).requiredDocuments(careerId)).toEqual({ required: 3, missing: ["Guía", "Reglamento"] })
    expect(await new PrismaSetupRepository(db as unknown as PrismaService).requiredDocuments(careerId)).toEqual({ required: 3, missing: ["Guía", "Reglamento"] })
    expect(asked).toEqual([[careerId, institutional], [careerId, institutional]])
  })
})

describe("syllabus counts of the process", () => {
  it("splits what is not approved by who has to act, with the same visible status every role sees", async () => {
    const rows = [
      { status: "sin_iniciar", total: 4 },
      { status: "borrador", total: 2 },
      { status: "correccion_biblioteca", total: 1 },
      { status: "pendiente_firma_docente", total: 1 },
      { status: "en_coordinacion", total: 3 },
      { status: "en_biblioteca", total: 2 },
      { status: "aprobado", total: 5 },
    ]
    const db = { $queryRaw: async () => rows } as unknown as Db
    const expected = { total: 18, approved: 5, notStarted: 4, inReview: 5 }
    expect(await setupRepositoryOn(db).processSyllabusCounts("process")).toEqual(expected)
    expect(await new PrismaSetupRepository(db as unknown as PrismaService).processSyllabusCounts("process")).toEqual(expected)
  })
})
