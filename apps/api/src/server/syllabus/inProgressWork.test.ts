import { describe, expect, it, vi } from "vitest"
import { fakeNotificationTransaction, notificationWorld, recipient } from "../notifications/testing"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { returnApprovals } from "./coordinationHandover"
import { anotherProcessInProgress } from "./finalizedChangeNotice"
import { fieldId, FORMATION_CONTENT, FORMATION_FIELD_ID, goldenTemplate, withFormation } from "../configuration/testing"
import { templateFields } from "../configuration/templatePresentation"
import { definitionHash } from "../ficha/definitionHash"
import { InProgressWork } from "./inProgressWork"
import { GenerationRejected } from "./inProgressWorkHelpers"
import { OWN_TEXT_LOSS_MODE } from "@silabos/shared/schemas/imports"
import { convocationsToReopen, reopenProcess } from "./reopenCatchUp"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000001"
const CONVOCATION = "0195e7a0-0000-7000-8000-000000000002"
const PARALLEL = "0195e7a0-0000-7000-8000-000000000003"
const CAREER = "0195e7a0-0000-7000-8000-000000000004"
const PERIOD = "0195e7a0-0000-7000-8000-000000000005"
const REVISION = "0195e7a0-0000-7000-8000-000000000006"
const PROCESS = "0195e7a0-0000-7000-8000-000000000007"

type Statement = { kind: "query" | "execute"; text: string }

function recordingDb(reply: (text: string) => unknown[]): { db: Db; statements: Statement[] } {
  const statements: Statement[] = []
  const run = (kind: Statement["kind"]) => async (query: Prisma.Sql) => {
    const text = query.text.replace(/\s+/g, " ").trim()
    statements.push({ kind, text })
    return kind === "execute" ? 1 : reply(text)
  }
  return { db: { $queryRaw: run("query"), $executeRaw: run("execute") } as unknown as Db, statements }
}

const syllabusRow = { id: SYLLABUS, convocation_id: CONVOCATION, parallel_id: PARALLEL, state: "aprobado", context: '{"subject":{"name":"Cálculo"}}', started: true, version: 3 }

function locks(statements: Statement[]): string[] {
  return statements.map((statement) => statement.text).filter((text) => /for (update|share)|SET LOCAL/.test(text))
}

describe("InProgressWork locking", () => {
  it("locks the syllabi in id order when asked", async () => {
    const { db, statements } = recordingDb(() => [syllabusRow])
    const work = new InProgressWork(db, () => {})
    const syllabi = await work.syllabi(Prisma.sql`silabos.silabo_id = ${SYLLABUS}::uuid`, { lock: true, ordered: true })
    expect(syllabi).toEqual([{ id: SYLLABUS, convocationId: CONVOCATION, parallelId: PARALLEL, state: "aprobado", context: { subject: { name: "Cálculo" } }, started: true, version: 3 }])
    expect(statements[0].text).toMatch(/from silabos where silabos\.silabo_id = \$1::uuid order by silabos\.silabo_id asc for update of silabos$/)
  })

  it("regenerates locking syllabi, clearing history, then convocations, parallels and assignments in that order", async () => {
    const { db, statements } = recordingDb((text) => {
      if (text.startsWith("select silabos.silabo_id::text as id, silabos.convocatoria_carrera_id")) return [syllabusRow]
      if (text.includes("from docentes_vigentes_silabo")) return []
      if (text.includes("convocatoria.carrera_id::text as career_id, proceso.periodo_academico_id")) return [{ id: CONVOCATION, career_id: CAREER, period_id: PERIOD }]
      if (text.startsWith("select revision_silabo_id::text as id from revisiones_silabo where silabo_id in")) return []
      if (text.startsWith("select convocatoria_carrera_id::text as id from convocatorias_carreras")) return [{ id: CONVOCATION }]
      if (text.startsWith("select convocatoria.carrera_id::text as career_id")) return [{ career_id: CAREER, period_id: PERIOD }]
      if (text.startsWith("select paralelo.paralelo_id::text as id")) return [{ id: PARALLEL, subject_id: CAREER, code: "A", shift: "matutina", subject: "Cálculo", campus: null, modality: "presencial", teachers: 1 }]
      if (text.startsWith("select silabos.paralelo_id::text as id from silabos where silabos.convocatoria_carrera_id")) return [{ id: PARALLEL }]
      return []
    })
    const work = new InProgressWork(db, () => {})
    expect(await work.regenerate({ careerIds: CAREER })).toEqual({ deleted: 1, generated: 0 })
    const sequence = locks(statements)
    expect(sequence).toHaveLength(5)
    expect(sequence[0]).toMatch(/^select silabos\.silabo_id::text as id, .* from silabos where .*convocatoria_curso\.carrera_id = \$1::uuid.* for update of silabos$/)
    expect(sequence[1]).toBe("SET LOCAL app.reinicio_institucional = 'on'")
    expect(sequence[2]).toMatch(/^select convocatoria_carrera_id::text as id from convocatorias_carreras where convocatoria_carrera_id in \(\$1::uuid\) .* for update$/)
    expect(sequence[3]).toMatch(/^select paralelo\.paralelo_id::text as id, .* order by paralelo\.asignatura_id asc, paralelo\.codigo_paralelo asc for update of paralelo$/)
    expect(sequence[4]).toMatch(/^select asignacion_paralelo_id from asignaciones_paralelo where paralelo_id in \(\$1::uuid\) and asignacion_paralelo_activa = true for update$/)
    const deletes = statements.filter((statement) => statement.kind === "execute").map((statement) => statement.text.split(" where ")[0])
    expect(deletes).toEqual(["SET LOCAL app.reinicio_institucional = 'on'", "delete from firmas_silabo", "delete from notificaciones", "delete from silabos"])
  })

  it("returns decided approvals undoing decisions inside the restart window and deleting files only after commit", async () => {
    const { db, statements } = recordingDb((text) => {
      if (text.startsWith("select revision_silabo_id::text as id from revisiones_silabo")) return [{ id: REVISION }]
      if (text.startsWith("select archivo_pdf_id::text as object_id")) return [{ object_id: null }]
      return []
    })
    const callbacks: Array<() => unknown> = []
    const work = new InProgressWork(db, (callback) => void callbacks.push(callback))
    const returned = await returnApprovals(db, work.afterCommit, CAREER, async () => [
      { id: SYLLABUS, convocationId: CONVOCATION, parallelId: PARALLEL, state: "aprobado", context: {}, started: true, version: 3 },
    ])
    expect(returned).toEqual([SYLLABUS])
    expect(statements.filter((statement) => statement.kind === "execute").map((statement) => statement.text)).toEqual([
      "SET LOCAL app.reinicio_institucional = 'on'",
      "delete from firmas_silabo where revision_silabo_id = $1::uuid and firmado_como = $2",
      "delete from exportaciones_silabo where revision_silabo_id = $1::uuid",
      "delete from aprobaciones where revision_silabo_id = $1::uuid",
      "delete from revisiones_coordinacion where revision_silabo_id = $1::uuid",
      "SET LOCAL app.reinicio_institucional = 'off'",
      "update silabos set estado_silabo = 'en_revision', version_borrador = $1 where silabo_id = $2::uuid",
    ])
    expect(callbacks).toHaveLength(1)
  })

  it("locks the other processes only when asked", async () => {
    const { db, statements } = recordingDb(() => [{ id: PROCESS }])
    expect(await anotherProcessInProgress(db, PROCESS)).toBe(true)
    expect(await anotherProcessInProgress(db, PROCESS, true)).toBe(true)
    expect(statements[0].text).toMatch(/<> \$1::uuid limit 1$/)
    expect(statements[1].text).toMatch(/<> \$1::uuid for update$/)
  })

  it("reopens a process locking its convocations before its syllabi and restoring their states", async () => {
    const { db, statements } = recordingDb((text) => {
      if (text.startsWith("select convocatoria_carrera_id::text as id, estado_previo_cierre_convocatoria_carrera")) return [{ id: CONVOCATION, previous: "abierto" }]
      if (text.startsWith("select convocatoria_carrera_id::text as id from convocatorias_carreras")) return [{ id: CONVOCATION }]
      if (text.startsWith("select silabos.silabo_id::text as id")) return [{ ...syllabusRow, context: '{"closed_document":{}}' }]
      return []
    })
    expect(await convocationsToReopen(db, PROCESS)).toEqual([CONVOCATION])
    expect(await reopenProcess(new InProgressWork(db, () => {}), PROCESS)).toEqual([CONVOCATION])
    const sequence = locks(statements)
    expect(sequence[0]).toMatch(/order by convocatoria_carrera_id asc for update$/)
    expect(sequence[1]).toMatch(/order by convocatoria_carrera_id asc for update$/)
    expect(sequence[2]).toMatch(/order by silabos\.silabo_id asc for update of silabos$/)
    const writes = statements.filter((statement) => statement.kind === "execute").map((statement) => statement.text.split(" set ")[0])
    expect(writes).toEqual(["update silabos", "update convocatorias_carreras", "update convocatorias_universidad"])
  })
})

describe("InProgressWork generation", () => {
  it("writes every generated value with the fingerprint of its definition and carries the teacher formation", async () => {
    const formation = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Magíster en Redes" }] }] }
    const writes: Prisma.Sql[] = []
    const reply = (text: string): unknown[] => {
      if (text.startsWith("select convocatoria.carrera_id::text as career_id")) return [{ career_id: CAREER, period_id: PERIOD }]
      if (text.startsWith("select paralelo.paralelo_id::text as id")) return [{ id: PARALLEL, subject_id: CAREER, code: "A", shift: "matutina", subject: "Cálculo", campus: null, modality: "presencial", teachers: 1 }]
      if (text.startsWith("select asignatura.asignatura_id::text as id")) return [{ id: CAREER, code: "C1", name: "Cálculo", cycle: 1, position: 1, unit: null, credits: "2.00", hours_ac: "1.00", hours_pae: "1.00", hours_aa: "1.00", career_id: CAREER, career_code: "SW", career_name: "Software", cycle_count: 8, faculty_id: null, faculty: null, faculty_logo: null }]
      if (text.startsWith("select codigo_periodo_academico as code")) return [{ code: "2026-1", weeks: 16 }]
      if (text.includes("order by silabos.guardado_en desc")) return [{ value: JSON.stringify(formation) }]
      if (text.startsWith("select docentes_vigentes_silabo.usuario_id")) return [{ id: "t1" }]
      return []
    }
    const db = {
      $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => reply((query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)).text.replace(/\s+/g, " ").trim()),
      $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => (writes.push(query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)), 1),
    } as unknown as Db
    const work = new InProgressWork(db, () => {})
    const template = withFormation()
    Reflect.set(work, "template", template)
    await work.generateForParallel(CONVOCATION, PARALLEL)
    const inserts = writes.filter((query) => query.text.includes("insert into valores_campo"))
    const career = templateFields(template).filter((field) => field.responsible !== "institucional")
    expect(inserts).toHaveLength(career.length + 1)
    for (const insert of inserts) expect(insert.text.replace(/\s+/g, " ")).toContain("valor_campo, huella_definicion_campo)")
    for (const [index, field] of career.entries()) expect(inserts[index].values.at(-1)).toBe(definitionHash(field.content))
    expect(inserts.at(-1)?.values.slice(2)).toEqual([FORMATION_FIELD_ID, JSON.stringify(formation), definitionHash(FORMATION_CONTENT)])
  })
})

describe("InProgressWork generation across mallas", () => {
  const CURRENT = "0195e7a0-0000-7000-8000-0000000000a1"
  const SECOND = "0195e7a0-0000-7000-8000-0000000000a2"
  const subjectRow = (id: string, malla: string, name: string) => ({
    id, code: id.slice(-2), name, cycle: 1, position: 1, unit: null, credits: "2.00", hours_ac: "1.00", hours_pae: "1.00", hours_aa: "1.00",
    career_id: CAREER, career_code: "SW", career_name: "Software", curriculum_id: `${malla}-id`, curriculum_name: malla, cycle_count: 4, faculty_id: null, faculty: null, faculty_logo: null,
  })

  function generationDb(parallels: { id: string; subject_id: string; subject: string }[]) {
    const queries: string[] = []
    const syllabi: Prisma.Sql[] = []
    const subjects: Record<string, unknown> = { [CURRENT]: subjectRow(CURRENT, "Malla SW-9", "Redes"), [SECOND]: subjectRow(SECOND, "Malla SW-8", "Cálculo") }
    const reply = (query: Prisma.Sql): unknown[] => {
      const text = query.text.replace(/\s+/g, " ").trim()
      queries.push(text)
      if (text.startsWith("select convocatoria.carrera_id::text as career_id")) return [{ career_id: CAREER, period_id: PERIOD }]
      if (text.startsWith("select paralelo.paralelo_id::text as id")) return parallels.map((row) => ({ ...row, code: "A", shift: "matutina", modality: "presencial", teachers: 1 }))
      if (text.startsWith("select asignatura.asignatura_id::text as id")) return [subjects[String(query.values[0])]]
      if (text.startsWith("select codigo_periodo_academico as code")) return [{ code: "2026-1", weeks: 16 }]
      return []
    }
    const toSql = (query: TemplateStringsArray | Prisma.Sql, values: unknown[]) => (query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values))
    const db = {
      $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => reply(toSql(query, values)),
      $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
        const sql = toSql(query, values)
        if (sql.text.includes("insert into silabos")) syllabi.push(sql)
        return 1
      },
    } as unknown as Db
    const work = new InProgressWork(db, () => {})
    Reflect.set(work, "template", withFormation())
    return { work, queries, syllabi }
  }

  it("generates syllabi only for subjects of a malla that is not closed (every vigente one), recording each syllabus's malla", async () => {
    const { work, queries, syllabi } = generationDb([
      { id: "0195e7a0-0000-7000-8000-0000000000b1", subject_id: CURRENT, subject: "Redes" },
      { id: "0195e7a0-0000-7000-8000-0000000000b2", subject_id: SECOND, subject: "Cálculo" },
    ])
    expect(await work.generateConvocation(CONVOCATION)).toBe(2)
    const parallels = queries.find((text) => text.startsWith("select paralelo.paralelo_id::text as id")) ?? ""
    expect(parallels).toMatch(/exists \(select 1 from mallas malla_abierta where malla_abierta\.malla_id = asignatura\.malla_id and malla_abierta\.estado_malla <> 'cerrada'\)/)
    expect(parallels).not.toMatch(/estado_malla = 'vigente'/)
    const stored = syllabi.map((sql) => JSON.parse(String(sql.values[3])) as { curriculum: { name: string } })
    expect(stored.map((context) => context.curriculum.name)).toEqual(["Malla SW-9", "Malla SW-8"])
  })

  it("asks for no parallel of a closed malla, so a career whose only malla is closed has nothing to generate", async () => {
    const { work, queries } = generationDb([])
    await expect(work.generateConvocation(CONVOCATION)).rejects.toMatchObject({ errors: { convocation: ["No existen paralelos de la carrera."] } })
    expect(queries.find((text) => text.startsWith("select paralelo.paralelo_id::text as id"))).toContain("malla_abierta.estado_malla <> 'cerrada'")
  })

  it("still generates one syllabus per parallel for a career with a single malla", async () => {
    const { work, syllabi } = generationDb([{ id: "0195e7a0-0000-7000-8000-0000000000b1", subject_id: CURRENT, subject: "Redes" }])
    expect(await work.generateConvocation(CONVOCATION)).toBe(1)
    expect(syllabi).toHaveLength(1)
  })
})

describe("InProgressWork academic context", () => {
  it("leaves the campus and the corequisites for the teacher: it neither reads nor stores them", async () => {
    const queries: string[] = []
    const reply = (text: string): unknown[] => {
      if (text.startsWith("select paralelo.paralelo_id::text as id")) return [{ id: PARALLEL, subject_id: CAREER, code: "A", shift: "matutina", subject: "Cálculo", modality: "presencial", teachers: 1 }]
      if (text.startsWith("select asignatura.asignatura_id::text as id")) return [{ id: CAREER, code: "C1", name: "Cálculo", cycle: 1, position: 1, unit: null, credits: "2.00", hours_ac: "1.00", hours_pae: "1.00", hours_aa: "1.00", career_id: CAREER, career_code: "SW", career_name: "Software", cycle_count: 8, faculty_id: null, faculty: null, faculty_logo: null }]
      if (text.startsWith("select previa.codigo_asignatura as code")) return [{ code: "M0" }]
      if (text.startsWith("select codigo_periodo_academico as code")) return [{ code: "2026-1", weeks: 16 }]
      return []
    }
    const db = {
      $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
        const text = (query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)).text.replace(/\s+/g, " ").trim()
        queries.push(text)
        return reply(text)
      },
      $executeRaw: async () => 1,
    } as unknown as Db
    const built = await new InProgressWork(db, () => {}).contextOf(PARALLEL, PERIOD)
    expect(built?.context.scheduled_subject).toEqual({ period: "2026-1", teaching_weeks: 16, modality: "Presencial" })
    expect(built?.context.subject).toMatchObject({ prerequisites: ["M0"] })
    expect(built?.context.subject).not.toHaveProperty("corequisites")
    expect(queries.join(" ")).not.toMatch(/campus|tipo_requisito/)
  })
})

describe("cambios de facultad o carrera", () => {
  const stored = { career: { name: "Software", faculty: "Facultad A", faculty_logo: "logo-a" }, subject: { name: "Cálculo" }, scheduled_subject: { modality: "Presencial" } }
  const changed = { career: { name: "Ingeniería de Software", faculty: "Facultad B", faculty_logo: "logo-b" }, subject: { name: "Cálculo" }, scheduled_subject: { modality: "En línea" } }

  async function syncing(state: string, fresh: object = changed, inherited = true) {
    const work = new InProgressWork(recordingDb(() => []).db, () => {})
    const internal = work as unknown as Record<string, () => unknown>
    const syllabus = { id: SYLLABUS, parallelId: PARALLEL, convocationId: CONVOCATION, state, context: structuredClone(stored), version: 1 }
    let pending: { context: unknown; backToDraft: boolean }[] = []
    vi.spyOn(internal, "syllabi").mockResolvedValue([syllabus] as never)
    vi.spyOn(internal, "profilesFor").mockResolvedValue(new Map() as never)
    vi.spyOn(internal, "convocationFacts").mockResolvedValue(new Map([[CONVOCATION, { careerId: CAREER, periodId: PERIOD }]]) as never)
    vi.spyOn(internal, "contextOf").mockResolvedValue({ parallel: { id: PARALLEL, subject_id: "subject", inherited_modality: inherited }, context: fresh } as never)
    vi.spyOn(internal, "applyChanges").mockImplementation(((changes: typeof pending) => {
      pending = changes
    }) as never)
    const returned = await work.sync(false, CAREER)
    return { returned, pending }
  }

  it.each(["en_revision", "aprobado"])("deja como está un sílabo %s: no vuelve a borrador ni cambia sus datos", async (state) => {
    expect(await syncing(state)).toEqual({ returned: 0, pending: [] })
  })

  it("actualiza un borrador con los datos nuevos", async () => {
    const { returned, pending } = await syncing("borrador")
    expect(returned).toBe(0)
    expect(pending).toHaveLength(1)
    expect(pending[0]).toMatchObject({ backToDraft: false, context: changed })
  })

  it("un cambio de la malla sí lo devuelve a borrador, ya con los datos nuevos de la carrera", async () => {
    await expect(syncing("aprobado", { ...changed, subject: { name: "Cálculo II" } })).rejects.toThrow()
  })

  it("una modalidad propia de la materia sigue devolviendo el sílabo a borrador", async () => {
    await expect(syncing("aprobado", { ...stored, scheduled_subject: { modality: "En línea" } }, false)).rejects.toThrow()
  })
})

describe("InProgressWork adapting to a new template", () => {
  const workSyllabus = (started: boolean) => ({ id: SYLLABUS, convocationId: CONVOCATION, parallelId: PARALLEL, state: "sin_iniciar", context: {}, started, version: 1 })

  it("restarts a syllabus nobody has opened yet", async () => {
    const { db } = recordingDb(() => [])
    const work = new InProgressWork(db, () => {})
    const restarted: string[] = []
    work.restartSyllabus = async (syllabus) => (restarted.push(syllabus.id), syllabus.id)
    await work.adaptToTemplate(workSyllabus(false))
    expect(restarted).toEqual([SYLLABUS])
  })

  it("adapts a syllabus the teacher opened, even if it is still not started, instead of restarting it", async () => {
    const { db, statements } = recordingDb(() => [])
    const work = new InProgressWork(db, () => {})
    const restarted: string[] = []
    work.restartSyllabus = async (syllabus) => (restarted.push(syllabus.id), syllabus.id)
    await work.adaptToTemplate(workSyllabus(true)).catch(() => undefined)
    expect(restarted).toEqual([])
    expect(statements[0]?.text).toContain("from valores_campo where silabo_id")
  })
})

describe("InProgressWork cuando Coordinación cambia un texto que el docente puede editar", () => {
  const FIELD = fieldId(8)
  const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: value }] }] })
  const profile = (value: string) => ({ ...text(value), attrs: { edited: true, teacherEdits: true } })

  async function written(held: unknown, before: unknown, after: unknown, confirmed = true): Promise<unknown> {
    const { db } = recordingDb((query) => (query.includes("from valores_campo") ? [{ value: JSON.stringify(held) }] : []))
    const work = new InProgressWork(db, () => {})
    const template = goldenTemplate()
    const internal = work as unknown as Record<string, () => unknown>
    const syllabus = { id: SYLLABUS, parallelId: PARALLEL, convocationId: CONVOCATION, state: "borrador", context: {}, version: 1 }
    let documents = new Map<string, unknown>()
    vi.spyOn(internal, "syllabi").mockResolvedValue([syllabus] as never)
    vi.spyOn(internal, "profileContext").mockResolvedValue({ template, definition: template.definition, store: {} } as never)
    vi.spyOn(internal, "profilesFor").mockResolvedValue(new Map([["subject", new Map([[FIELD, after]])]]) as never)
    vi.spyOn(internal, "convocationFacts").mockResolvedValue(new Map([[CONVOCATION, { careerId: CAREER, periodId: PERIOD }]]) as never)
    vi.spyOn(internal, "contextOf").mockResolvedValue({ parallel: { id: PARALLEL, subject_id: "subject" }, context: {} } as never)
    vi.spyOn(internal, "currentTeachers").mockResolvedValue(new Map([[SYLLABUS, ["teacher-1"]]]) as never)
    vi.spyOn(internal, "applyChanges").mockImplementation(((pending: { documents: Map<string, unknown> }[]) => {
      documents = pending[0]?.documents ?? new Map()
    }) as never)
    await work.sync(confirmed, CAREER, null, new Map([["subject", new Map([[FIELD, before as never]])]]))
    return documents.get(FIELD)
  }
  const refusal = async (held: unknown, before: unknown, after: unknown): Promise<unknown> => {
    try {
      await written(held, before, after, false)
      return null
    } catch (error) {
      return error instanceof GenerationRejected ? error.errors : error
    }
  }
  const closedField = { ...text("Texto fijo"), attrs: { edited: true, teacherLocked: true } }

  it("conserva el texto que el docente ya cambió", async () => {
    const own = { ...text("Cambio del docente"), attrs: { ownText: true } }
    expect(await written(own, profile("Texto anterior"), profile("Texto nuevo"))).toBeUndefined()
  })

  it("entrega el texto nuevo si el docente no lo tocó", async () => {
    expect(JSON.stringify(await written(profile("Texto anterior"), profile("Texto anterior"), profile("Texto nuevo")))).toContain("Texto nuevo")
  })

  it("vuelve al texto de Coordinación si se apaga «El docente puede editar»", async () => {
    const own = { ...text("Cambio del docente"), attrs: { ownText: true } }
    expect(JSON.stringify(await written(own, profile("Texto anterior"), { ...text("Texto fijo"), attrs: { edited: true, teacherLocked: true } }))).toContain("Texto fijo")
  })

  it("apagar «El docente puede editar» con texto propio del docente en un borrador pide confirmación y no cambia nada sin ella", async () => {
    const own = { ...text("Cambio del docente"), attrs: { ownText: true } }
    expect(await refusal(own, profile("Texto anterior"), closedField)).toEqual({
      purge_required: ["Este cambio quitará el texto propio del docente en 1 sílabo (1 docente): los campos que ya no puede editar mostrarán solo el texto de Coordinación."],
      purge_count: ["1"],
      purge_mode: [OWN_TEXT_LOSS_MODE],
    })
  })

  it("apagar «El docente puede editar» sin texto propio del docente no pide confirmación", async () => {
    expect(await refusal(profile("Texto anterior"), profile("Texto anterior"), closedField)).toBeNull()
  })

  it("al volver a encender «El docente puede editar» entrega el texto nuevo de Coordinación", async () => {
    const closed = { ...text("Texto fijo"), attrs: { edited: true, teacherLocked: true } }
    expect(JSON.stringify(await written(closed, closed, profile("Texto nuevo")))).toContain("Texto nuevo")
  })

  it("conserva el texto del docente si Coordinación cambia el suyo sin marcas", async () => {
    const own = { ...text("Cambio del docente"), attrs: { ownText: true } }
    expect(await written(own, profile("Texto anterior"), { ...text("Texto nuevo"), attrs: { edited: true } })).toBeUndefined()
  })
})

describe("InProgressWork reconstruye sílabos con tablas a las que el docente agregó filas", () => {
  const cell = (type: string, text: string) => ({ type, content: [text === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text }] }] })
  const grid = (header: string, ...rows: string[]) => ({ type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [cell("tableHeader", header)] }, ...rows.map((text) => ({ type: "tableRow", content: [cell("tableCell", text)] }))] }] })
  const editing = (value: string) => ({ ...grid("Actividad", value), attrs: { teacherEdits: true } })
  const own = { ...grid("Actividad", "Lectura", "Foro", "Taller"), attrs: { ownText: true } }

  async function rebuiltWith(held: unknown, before: unknown, after: unknown, content: unknown = grid("Actividad", "")): Promise<unknown> {
    const { db } = recordingDb((query) => (query.includes("from valores_campo") ? [{ value: JSON.stringify(held) }] : []))
    const work = new InProgressWork(db, () => {})
    const template = goldenTemplate()
    const target = templateFields(template).find((item) => item.id === fieldId(8))!
    target.content = content as never
    const internal = work as unknown as Record<string, () => unknown>
    const syllabus = { id: SYLLABUS, parallelId: PARALLEL, convocationId: CONVOCATION, state: "borrador", context: {}, version: 1 }
    let documents = new Map<string, unknown>()
    vi.spyOn(internal, "syllabi").mockResolvedValue([syllabus] as never)
    vi.spyOn(internal, "profileContext").mockResolvedValue({ template, definition: template.definition, store: {} } as never)
    vi.spyOn(internal, "profilesFor").mockResolvedValue(new Map([["subject", new Map([[target.id, after]])]]) as never)
    vi.spyOn(internal, "convocationFacts").mockResolvedValue(new Map([[CONVOCATION, { careerId: CAREER, periodId: PERIOD }]]) as never)
    vi.spyOn(internal, "contextOf").mockResolvedValue({ parallel: { id: PARALLEL, subject_id: "subject" }, context: {} } as never)
    vi.spyOn(internal, "applyChanges").mockImplementation(((pending: { documents: Map<string, unknown> }[]) => {
      documents = pending[0]?.documents ?? new Map()
    }) as never)
    await work.sync(true, CAREER, null, new Map([["subject", new Map([[target.id, before as never]])]]))
    return documents.get(target.id)
  }

  it("no toca el texto propio con filas añadidas cuando Coordinación cambia el suyo", async () => {
    expect(await rebuiltWith(own, editing("Antes"), editing("Después"))).toBeUndefined()
  })

  it("no toca las filas del docente cuando Coordinación marca «El docente llena esta tabla»", async () => {
    const filled = grid("Actividad", "Lectura", "Foro")
    const kept = JSON.stringify((await rebuiltWith(filled, null, { ...grid("Actividad", ""), attrs: { teacherFills: true } })) ?? filled)
    expect(kept).toContain("Lectura")
    expect(kept).toContain("Foro")
  })

  it("al regenerar el sílabo conserva las filas que el docente agregó", () => {
    const template = goldenTemplate()
    const target = { ...templateFields(template).find((item) => item.id === fieldId(8))!, content: grid("Actividad", "") as never }
    const work = new InProgressWork(recordingDb(() => []).db, () => {}) as unknown as { stillFits(...input: unknown[]): unknown }

    expect(JSON.stringify(work.stillFits(target, own, editing("Lectura"), { template, definition: template.definition }))).toContain("Taller")
  })
})

describe("aviso de sílabos que vuelven a borrador", () => {
  const OTHER_SYLLABUS = "0195e7a0-0000-7000-8000-000000000008"
  const TEACHER = "0195e7a0-0000-7000-8000-000000000009"

  async function noticesFor(ids: string[]) {
    const world = notificationWorld({ users: [recipient(TEACHER)], subjects: new Map(ids.map((id) => [id, "Cálculo"])) })
    const answer = async (query: Prisma.Sql | readonly string[]) => (String("text" in query ? query.text : query.join(" ")).includes("docentes_vigentes_silabo") ? [{ id: TEACHER }] : [])
    const db = { $queryRaw: answer, $executeRaw: async () => 1 } as unknown as Db
    await fakeNotificationTransaction(world, 0, async (scope) => {
      const work = new InProgressWork(db, scope.afterCommit, scope)
      vi.spyOn(work, "clearHistory").mockResolvedValue([])
      vi.spyOn(work as unknown as { convocationFacts: () => unknown }, "convocationFacts").mockResolvedValue(new Map([[CONVOCATION, { careerId: CAREER, periodId: PERIOD }]]) as never)
      const internal = work as unknown as { applyChanges(pending: unknown[]): Promise<void> }
      await internal.applyChanges(
        ids.map((id, index) => ({
          syllabus: { id, parallelId: PARALLEL, convocationId: CONVOCATION, state: "aprobado", context: {}, started: true, version: 3 },
          context: { subject: { name: index === 0 ? "Cálculo" : "Álgebra" } },
          documents: new Map(),
          backToDraft: true,
        })),
      )
    })
    return world.notifications
  }

  it("con un sílabo avisa de ese sílabo", async () => {
    expect(await noticesFor([SYLLABUS])).toEqual([expect.objectContaining({ userId: TEACHER, title: "Su sílabo cambió", resourceType: "silabo", resourceId: SYLLABUS })])
  })

  it("con varios del mismo cambio manda un solo aviso que los nombra", async () => {
    const notices = await noticesFor([SYLLABUS, OTHER_SYLLABUS])
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({ type: "silabo.devuelto_borrador", title: "Sus sílabos cambiaron", resourceType: "carrera", resourceId: CAREER, periodId: PERIOD })
    expect(notices[0]!.message).toBe("Cambiaron datos que usan los sílabos de Cálculo y Álgebra. Se conservó lo que había escrito; revíselos, envíelos y fírmelos de nuevo.")
  })
})

describe("S2: reescribir un borrador sin cambiar su estado invalida los guardados de una pestaña vieja", () => {
  const FIELD = fieldId(8)
  const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })

  async function versionsAfter(held: unknown | null, rebuilt: unknown, state = "borrador"): Promise<unknown[]> {
    const versions: unknown[] = []
    const db = {
      $queryRaw: async (query: Prisma.Sql) => (query.text.includes("from valores_campo") && held !== null ? [{ id: "value", value: JSON.stringify(held) }] : []),
      $executeRaw: async (query: Prisma.Sql) => {
        if (query.text.includes("update silabos") && query.text.includes("version_borrador")) versions.push(query.values[query.text.includes("datos_academicos_silabo") ? 1 : 0])
        return 1
      },
    } as unknown as Db
    const work = new InProgressWork(db, () => {}, { now: 0 } as never)
    const template = goldenTemplate()
    vi.spyOn(work, "profileContext").mockResolvedValue({ template, definition: template.definition, store: {} } as never)
    vi.spyOn(work, "clearHistory").mockResolvedValue([])
    const syllabus = { id: SYLLABUS, parallelId: PARALLEL, convocationId: CONVOCATION, state, context: {}, started: true, version: 3 }
    const internal = work as unknown as { applyChanges(pending: unknown[]): Promise<void> }
    await internal.applyChanges([{ syllabus, context: {}, documents: new Map([[FIELD, rebuilt]]), backToDraft: state !== "borrador" }])
    return versions
  }

  it("sube la versión cuando cambia un valor guardado", async () => {
    expect(await versionsAfter(text("Antes"), text("Después"))).toEqual([4])
  })

  it("sube la versión cuando agrega un valor", async () => {
    expect(await versionsAfter(null, text("Nuevo"))).toEqual([4])
  })

  it("no la sube si el valor es el mismo con las claves en otro orden", async () => {
    expect(await versionsAfter({ content: [{ content: [{ text: "Igual", type: "text" }], type: "paragraph" }], type: "doc" }, text("Igual"))).toEqual([])
  })
})

describe("syllabus generation while the career process is open", () => {
  const COMPLETE = "0195e7a0-0000-7000-8000-00000000000a"
  const INCOMPLETE = "0195e7a0-0000-7000-8000-00000000000b"
  const parallelOf = (id: string, subject: string) => ({ id, subject_id: subject, code: "A", shift: "matutina", subject: "Materia", modality: "presencial", teachers: 1 })

  function stubbed(reply: (text: string) => unknown[] = () => []) {
    const { db, statements } = recordingDb(reply)
    const work = new InProgressWork(db, () => {})
    const internals = work as unknown as Record<"convocationPeriod" | "parallelRows" | "generate", (...values: unknown[]) => Promise<unknown>>
    vi.spyOn(internals, "convocationPeriod").mockResolvedValue({ careerId: CAREER, periodId: PERIOD })
    vi.spyOn(internals, "parallelRows").mockResolvedValue([parallelOf("p-complete", COMPLETE), parallelOf("p-incomplete", INCOMPLETE)])
    const generate = vi.spyOn(internals, "generate").mockResolvedValue(SYLLABUS)
    vi.spyOn(work as unknown as { notifyAssigned: () => Promise<void> }, "notifyAssigned").mockResolvedValue(undefined)
    vi.spyOn(work, "completeSubjects").mockResolvedValue(new Set([COMPLETE]))
    return { work, generate, statements }
  }

  it("leaves out the subjects whose career project is incomplete when asked", async () => {
    const { work, generate } = stubbed()
    expect(await work.generateConvocation(CONVOCATION, { completeProfilesOnly: true, skipIncomplete: true })).toBe(1)
    expect(generate.mock.calls.map((call) => (call[2] as { id: string }).id)).toEqual(["p-complete"])
  })

  it("still generates every parallel when the career project is not asked for", async () => {
    const { work } = stubbed()
    expect(await work.generateConvocation(CONVOCATION, { skipIncomplete: true })).toBe(2)
  })

  it("creates the missing syllabi of completed subjects only in a process that is open on both sides", async () => {
    const { work, statements } = stubbed((text) => (text.includes("from convocatorias_carreras convocatoria inner join convocatorias_universidad") ? [{ id: CONVOCATION }] : []))
    const generation = vi.spyOn(work, "generateConvocation")
    expect(await work.generateCompleted(CAREER, [COMPLETE, INCOMPLETE])).toBe(1)
    expect(generation).toHaveBeenCalledWith(CONVOCATION, { subjectIds: [COMPLETE, INCOMPLETE], completeProfilesOnly: true, skipIncomplete: true, allowEmpty: true, notifyTeacher: true })
    expect(statements[0].text).toMatch(/estado_convocatoria_carrera = 'abierto' and proceso\.estado_convocatoria_universidad = 'abierto'/)
  })

  it("creates nothing without an open process", async () => {
    const { work, generate } = stubbed()
    expect(await work.generateCompleted(CAREER, [COMPLETE])).toBe(0)
    expect(generate).not.toHaveBeenCalled()
  })
})
