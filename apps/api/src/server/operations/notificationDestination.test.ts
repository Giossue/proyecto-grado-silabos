import { describe, expect, it } from "vitest"
import type { RoleAssignmentRecord } from "../auth/types"
import { resolveDestination, type DestinationLookups } from "./notificationDestination"

const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const REVISION = "70000000-0000-4000-8000-000000000001"
const CAREER = "c0000000-0000-4000-8000-000000000001"
const USER = "a0000000-0000-4000-8000-000000000001"

const lookups: DestinationLookups = {
  processCareerIds: async () => [],
  convocationCareerIds: async () => [],
  syllabusExists: async () => true,
  syllabusCareerId: async () => CAREER,
  latestRevisionId: async () => REVISION,
  teacherAssignmentIds: async () => [],
  artifactRevision: async () => null,
}

const roles: RoleAssignmentRecord[] = [
  { id: "r-coordinacion", userId: USER, role: "coordinador", careerId: CAREER, careerLabel: "Software" },
  { id: "r-biblioteca", userId: USER, role: "bibliotecario", careerId: null, careerLabel: null },
]

const pathOf = async (type: string) => (await resolveDestination({ type, resourceType: "silabo", resourceId: SYLLABUS }, USER, null, roles, lookups))?.path

describe("where a review notice opens", () => {
  it("opens the coordination review for a sent or corrected syllabus and the library review once coordination approved it", async () => {
    expect(await pathOf("silabo.enviado")).toBe(`/coordinacion/revision/cola/${REVISION}`)
    expect(await pathOf("silabo.reenviado_coordinacion")).toBe(`/coordinacion/revision/cola/${REVISION}`)
    expect(await pathOf("coordinacion.aprobado")).toBe(`/biblioteca/revision/cola/${REVISION}`)
  })
})

describe("where the notice about the signing authorities opens", () => {
  it("opens their screen for an administrator and nothing for another role", async () => {
    const administrator: RoleAssignmentRecord = { id: "r-admin", userId: USER, role: "administrador", careerId: null, careerLabel: null }
    const notice = { type: "firma.entidades_desactualizadas", resourceType: null, resourceId: null }
    expect(await resolveDestination(notice, USER, null, [...roles, administrator], lookups)).toEqual({ assignment: administrator, path: "/admin/entidades-firma" })
    expect(await resolveDestination(notice, USER, null, roles, lookups)).toBeNull()
  })
})

describe("where a process notice opens", () => {
  const other = "c0000000-0000-4000-8000-000000000002"
  const teaching: RoleAssignmentRecord[] = [
    { id: "r-software", userId: USER, role: "docente", careerId: CAREER, careerLabel: "Software" },
    { id: "r-redes", userId: USER, role: "docente", careerId: other, careerLabel: "Redes" },
  ]
  const inBoth = { ...lookups, processCareerIds: async () => [CAREER, other] }

  it.each(["proceso.plazo_extendido", "proceso.plantilla_rehecho", "convocatoria.reanudada"])("keeps the teacher in the career they are using: %s", async (type) => {
    const notice = { type, resourceType: "proceso_silabos", resourceId: "p" }
    expect(await resolveDestination(notice, USER, teaching[1]!, teaching, inBoth)).toEqual({ assignment: teaching[1], path: "/docente/mis-silabos" })
    expect((await resolveDestination(notice, USER, null, teaching, inBoth))?.assignment?.id).toBe("r-software")
  })
})
