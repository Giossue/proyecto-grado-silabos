// @vitest-environment node
import { describe, expect, it } from "vitest"
import { buildIdentification } from "../syllabus/identificationCard"
import { loadSubjectContext, subjectAcademicContext, type SubjectContextRow } from "./subjectProfilePreview"
import type { Db } from "../../prisma/db"
import { Prisma } from "../../generated/prisma/client"

const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"
const FACULTY = "01a1c5bc-798f-72af-b64b-3cd174a1687b"
const SUBJECT = "01a1c5bc-7a00-7000-8000-0000000000aa"
const MALLA = "01a1c5bc-7a00-7000-8000-0000000000bb"

const SUBJECT_ROW: SubjectContextRow = {
  id: SUBJECT,
  code: "SW-P7-037",
  name: "Inteligencia artificial",
  cycle: 7,
  position: 2,
  unit: "profesional",
  credits: "2.00",
  hours_ac: "32.00",
  hours_pae: "16.00",
  hours_aa: "48.00",
  career_id: CAREER,
  career_code: "SW",
  career_name: "Software",
  curriculum_id: MALLA,
  curriculum_name: "Malla 2022",
  cycle_count: 8,
  faculty_id: FACULTY,
  faculty: "Ciencias Administrativas",
  faculty_logo: null,
}

describe("subjectAcademicContext", () => {
  it("builds the curriculum snapshot of the subject with the keys of AcademicContextSnapshot::forSubject", () => {
    const context = subjectAcademicContext(SUBJECT_ROW, [{ code: "SW-P6-032" }, { code: "SW-P5-021" }])
    expect(Object.keys(context)).toEqual(["schema_version", "career", "curriculum", "subject"])
    expect(context.career).toEqual({ id: CAREER, code: "SW", name: "Software", faculty: "Ciencias Administrativas", faculty_id: FACULTY, faculty_logo: null })
    expect(context.curriculum).toEqual({ id: MALLA, name: "Malla 2022", cycle_count: 8 })
    expect(context.subject).toEqual({
      id: SUBJECT,
      code: "SW-P7-037",
      name: "Inteligencia artificial",
      cycle: 7,
      position: 2,
      organization_unit: "Unidad profesional",
      credits: "2.00",
      total_hours: 96,
      hours_ac: "32.00",
      hours_pae: "16.00",
      hours_aa: "48.00",
      prerequisites: ["SW-P5-021", "SW-P6-032"],
    })
    expect(buildIdentification(context, [], [], [])).toMatchObject({
      faculty: "Ciencias Administrativas",
      career: "Software",
      subject: "Inteligencia artificial",
      cycle: "Séptimo",
      code: "SW-P7-037",
      prerequisites: "SW-P5-021, SW-P6-032",
      teacher_campus: "",
      teacher_corequisites: "",
      organization_unit: "Unidad profesional",
      hours_ac: "32",
      hours_pae: "16",
      credits: "2",
      modality: "",
      period: "",
      teacher: "",
    })
  })
})

describe("loadSubjectContext", () => {
  it("lists every requirement of the subject as a prerequisite without reading a requirement type", async () => {
    const queries: string[] = []
    const db = {
      $queryRaw: async (strings: TemplateStringsArray) => {
        const text = strings.join("?").replace(/\s+/g, " ")
        queries.push(text)
        if (text.includes("from asignaturas asignatura")) return [{ ...SUBJECT_ROW, cycle_count: 8 }]
        return [{ code: "SW-P6-032" }, { code: "SW-P5-021" }]
      },
    } as unknown as Db
    const context = await loadSubjectContext(db, SUBJECT)
    expect(context?.subject).toMatchObject({ prerequisites: ["SW-P5-021", "SW-P6-032"] })
    expect(context?.subject).not.toHaveProperty("corequisites")
    expect(queries.join(" ")).not.toMatch(/tipo_requisito|campus/)
  })

  it("takes the cycle count and the name «Malla <código>» from the malla of the subject, not from the career", async () => {
    const queries: string[] = []
    const db = {
      $queryRaw: async (raw: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
        const text = (raw instanceof Prisma.Sql ? raw : Prisma.sql(raw, ...values)).text.replace(/\s+/g, " ")
        queries.push(text)
        if (text.includes("from asignaturas asignatura")) return [{ ...SUBJECT_ROW, curriculum_name: "Malla SW-8", cycle_count: 3 }]
        return []
      },
    } as unknown as Db
    const context = await loadSubjectContext(db, SUBJECT)
    expect(context?.curriculum).toEqual({ id: MALLA, name: "Malla SW-8", cycle_count: 3 })
    expect(queries[0]).toContain("inner join mallas malla on malla.malla_id = asignatura.malla_id")
    expect(queries[0]).toContain("('Malla ' || malla.codigo_malla) as curriculum_name")
    expect(queries[0]).not.toContain("nombre_malla")
    expect(queries[0]).toContain("malla.numero_ciclos as cycle_count")
    expect(queries[0]).not.toContain("carrera.numero_ciclos")
  })
})
