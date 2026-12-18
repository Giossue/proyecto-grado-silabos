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
