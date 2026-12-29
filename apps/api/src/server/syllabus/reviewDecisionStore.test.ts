import { describe, expect, it } from "vitest"
import type { Prisma } from "../../generated/prisma/client"
import { fakeDb } from "../shared/testing"
import { lockedDecisionBlock, reviewDecisionTx, teacherEditableKeys } from "./reviewDecisionStore"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000001"
const PROCESS = "0195e7a0-0000-7000-8000-000000000002"
const CONVOCATION = "0195e7a0-0000-7000-8000-000000000003"

function decisionRows(state: string, processState = "en_curso") {
  return (query: Prisma.Sql): unknown[] => {
    if (query.text.includes("as process_id")) return [{ id: CONVOCATION, process_id: PROCESS }]
    if (query.text.includes("as process_state")) return [{ state, process_state: processState }]
    return []
  }
}

const compact = (query: Prisma.Sql) => query.text.replace(/\s+/g, " ")

describe("lockedDecisionBlock", () => {
  it("locks the institutional process for share before the career convocation", async () => {
    const { db, queries } = fakeDb(decisionRows("en_curso"))
    expect(await lockedDecisionBlock(db, SYLLABUS)).toBeNull()
    expect(queries).toHaveLength(3)
    expect(compact(queries[0])).not.toMatch(/for (share|update)/)
    expect(compact(queries[1])).toMatch(/from convocatorias_universidad where convocatoria_universidad_id = \$1::uuid limit 1 for share$/)
    expect(queries[1].values).toEqual([PROCESS])
    expect(compact(queries[2])).toMatch(/limit 1 for share of convocatoria$/)
    expect(queries[2].values).toEqual([CONVOCATION])
  })

  it("reads without locks when asked and keeps the closed and process-paused answers", async () => {
    const plain = fakeDb(decisionRows("en_curso"))
    await lockedDecisionBlock(plain.db, SYLLABUS, false)
    expect(plain.queries).toHaveLength(2)
    expect(plain.queries.map(compact).join(" ")).not.toMatch(/for share/)
    expect(await lockedDecisionBlock(fakeDb(decisionRows("cerrado")).db, SYLLABUS)).toBe("El proceso de sílabos está cerrado: la revisión queda solo para consulta y no admite decisiones.")
    expect(await lockedDecisionBlock(fakeDb(decisionRows("en_curso", "pausado")).db, SYLLABUS)).toBe(
      "Administración pausó el proceso de sílabos: las revisiones se retoman cuando se reanude.",
    )
    expect(await lockedDecisionBlock(fakeDb(() => []).db, SYLLABUS)).toBe("El proceso de sílabos está cerrado: la revisión queda solo para consulta y no admite decisiones.")
  })
})

describe("the deadline while deciding", () => {
  it("reads the due date of the syllabus process in the institution's time zone", async () => {
    const { db, queries } = fakeDb(() => [{ due_on: "2026-12-01" }])
    expect(await reviewDecisionTx(db, () => undefined, 0).dueOn(SYLLABUS)).toBe("2026-12-01")
    expect(compact(queries[0])).toContain("to_char(proceso.fecha_entrega at time zone")
    expect(queries[0].values).toContain(SYLLABUS)
    expect(await reviewDecisionTx(fakeDb(() => []).db, () => undefined, 0).dueOn(SYLLABUS)).toBeNull()
  })
})

describe("the reviewer's role while deciding", () => {
  const decide = (active: boolean) => {
    const rows = decisionRows("en_curso")
    const { db } = fakeDb((query) => (query.text.includes("from asignaciones_rol") ? (active ? [{ id: PROCESS }] : []) : rows(query)))
    return reviewDecisionTx(db, () => undefined, 0).lockedDecisionBlock(SYLLABUS, { id: PROCESS })
  }

  it("blocks the decision when the role was removed meanwhile", async () => {
    expect(await decide(true)).toBeNull()
    expect(await decide(false)).toBe("Su rol ya no está activo. Vuelva a ingresar.")
  })
})

describe("reviewDecisionTx locks", () => {
  it("locks only the syllabus row and only the revision row", async () => {
    const { db, queries } = fakeDb((query) =>
      query.text.includes('from "silabos"')
        ? [{ id: SYLLABUS, state: "en_revision", version: 3, convocationId: CONVOCATION, parallelId: PROCESS }]
        : [{ id: PROCESS, number: 2, requested: true }],
    )
    const tx = reviewDecisionTx(db, () => undefined, 1767225600)
    expect(await tx.lockSyllabus(SYLLABUS)).toEqual({ id: SYLLABUS, state: "en_revision", version: 3, convocationId: CONVOCATION, parallelId: PROCESS })
    expect(await tx.lockRevision(PROCESS)).toEqual({ id: PROCESS, number: 2, correctionRequested: true })
    expect(compact(queries[0])).toMatch(/limit 1 for update of "silabos"$/)
    expect(compact(queries[1])).toMatch(/limit 1 for update of "revisiones_silabo"$/)
  })
})

describe("reviewDecisionTx correction", () => {
  const comment = { section_key: "objetivos", field_key: "objetivos_especificos", label: "Objetivos específicos", part: null, quote: null, text: "Use un verbo medible." }

  it("writes the anchored comments in the same update as the correction, and null without them", async () => {
    const { db, queries } = fakeDb(() => [])
    const tx = reviewDecisionTx({ ...db, $executeRaw: db.$queryRaw } as typeof db, () => undefined, 1767225600)
    await tx.requestCorrection(PROCESS, "Objetivos específicos: Use un verbo medible.", "coordinacion", SYLLABUS, 1767225600, [comment])
    await tx.requestCorrection(PROCESS, "Revise la bibliografía del curso.", "coordinacion", SYLLABUS, 1767225600)
    expect(queries).toHaveLength(2)
    expect(compact(queries[0])).toMatch(/"correccion_comentarios" = \$5::jsonb where/)
    expect(queries[0].values[4]).toBe(JSON.stringify([comment]))
    expect(queries[1].values[4]).toBeNull()
  })
})

describe("reviewDecisionTx stage", () => {
  const stageOf = (row: { approved: boolean; verified: boolean; final: boolean }) => reviewDecisionTx(fakeDb(() => [row]).db, () => undefined, 1767225600).revisionStage(PROCESS)

  it("goes to coordination first, then to the library, then to the teacher's final signature", async () => {
    expect(await stageOf({ approved: false, verified: false, final: true })).toBe("coordinacion")
    expect(await stageOf({ approved: false, verified: true, final: true })).toBe("coordinacion")
    expect(await stageOf({ approved: true, verified: false, final: true })).toBe("biblioteca")
    expect(await stageOf({ approved: true, verified: true, final: true })).toBe("docente")
    expect(await stageOf({ approved: true, verified: true, final: false })).toBeNull()
  })
})

describe("teacherEditableKeys", () => {
  it("are the keys of the questions of the form", async () => {
    const question = (clave: string) => ({ clave, nombre: "Pregunta", tipo: "corta", obligatoria: false })
    const form = JSON.stringify({ secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("tema"), question("resumen")] }, { clave: "cierre", titulo: "Cierre", preguntas: [question("firma")] }] })

    expect([...(await teacherEditableKeys(fakeDb(() => [{ id: PROCESS, modifiedAt: null, definition: "{}", form }]).db))]).toEqual(["tema", "resumen", "firma"])
    expect([...(await teacherEditableKeys(fakeDb(() => []).db))]).toEqual([])
  })
})
