import { describe, expect, it, vi } from "vitest"
import { fakeNotificationTransaction, notificationWorld, recipient } from "../notifications/testing"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { returnApprovals } from "./coordinationHandover"
import { anotherProcessInProgress } from "./finalizedChangeNotice"
import { InProgressWork } from "./inProgressWork"
import { processWriteTx } from "./processWriteStore"
import { convocationsToReopen, ReopenCatchUp, reopenProcess } from "./reopenCatchUp"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000001"
const CONVOCATION = "0195e7a0-0000-7000-8000-000000000002"
const PARALLEL = "0195e7a0-0000-7000-8000-000000000003"
const CAREER = "0195e7a0-0000-7000-8000-000000000004"
const PERIOD = "0195e7a0-0000-7000-8000-000000000005"
const REVISION = "0195e7a0-0000-7000-8000-000000000006"
const PROCESS = "0195e7a0-0000-7000-8000-000000000007"

type Statement = { kind: "query" | "execute"; text: string; values: unknown[] }

function recordingDb(reply: (text: string) => unknown[]): { db: Db; statements: Statement[] } {
  const statements: Statement[] = []
  const run = (kind: Statement["kind"]) => async (query: Prisma.Sql) => {
    const text = query.text.replace(/\s+/g, " ").trim()
    statements.push({ kind, text, values: query.values })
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
    const writes = statements.filter((statement) => statement.kind === "execute").map((statement) => statement.text.split(/ where | set /)[0])
    expect(writes).toEqual([
      "SET LOCAL app.reinicio_institucional = 'on'",
      "delete from firmas_silabo",
      "delete from notificaciones",
      "update mensajes_ia mensaje",
      "update sesiones_ia sesion",
      "delete from silabos",
      "update sesiones_ia sesion",
    ])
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
      "delete from aprobaciones_silabo where revision_silabo_id = $1::uuid",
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
      if (text.startsWith("select convocatoria_carrera_id::text as id, estado_previo_cierre_convocatoria_carrera")) return [{ id: CONVOCATION, previous: "en_curso" }]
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
    expect(writes).toEqual(["update silabos", "update silabos", "update convocatorias_carreras", "update convocatorias_universidad"])
    expect(statements.some(({ text }) => text.startsWith("update silabos set docente_cierre_id = null, datos_academicos_silabo = datos_academicos_silabo - 'closing'"))).toBe(true)
  })
})

describe("reopening when the teacher of a parallel changed", () => {
  const changed = async (closingTeacher: string | null, afterClose = true) => {
    const { db } = recordingDb((text) => {
      if (text.startsWith("select silabos.silabo_id::text as id")) return [{ ...syllabusRow, state: "borrador", started: true }]
      if (text.startsWith("select convocatoria.carrera_id::text as career_id, periodo")) return [{ career_id: CAREER, period_code: null, parallel_code: null, parallel_shift: null, subject_id: PERIOD, generates: true, closing_teacher_id: closingTeacher }]
      if (text.startsWith("select asignacion.paralelo_id::text as parallel_id")) return [{ parallel_id: PARALLEL, after_close: afterClose, user_id: "actual" }]
      return []
    })
    const work = new InProgressWork(db, () => {})
    vi.spyOn(work, "returningToDraft").mockResolvedValue([])
    return (await new ReopenCatchUp(work, () => undefined).plan([CONVOCATION], PROCESS, true)).teachers
  }

  it("restarts the draft only when it belonged to someone else, whatever their e-mail is now", async () => {
    expect(await changed("otro")).toEqual([{ parallelId: PARALLEL, previous: "otro" }])
    expect(await changed("actual")).toEqual([])
    expect(await changed("otro", false)).toEqual([])
  })
})

describe("the chats of the assistant when their syllabus goes away", () => {
  const syllabus = { id: SYLLABUS, convocationId: CONVOCATION, parallelId: PARALLEL }

  async function endings(run: (work: InProgressWork) => Promise<unknown>) {
    const { db, statements } = recordingDb((text) => {
      if (text.startsWith("select silabos.silabo_id::text as id")) return [syllabusRow]
      return []
    })
    const work = new InProgressWork(db, () => {}, { now: 0 } as never)
    const internals = work as unknown as Record<"generateForParallel" | "generateConvocation" | "notifyRestarted", () => unknown>
    for (const name of ["generateForParallel", "generateConvocation", "notifyRestarted"] as const) vi.spyOn(internals, name).mockResolvedValue(0)
    await run(work)
    const texts = statements.map(({ text }) => text)
    const kept = texts.findIndex((text) => text.startsWith("update sesiones_ia sesion set silabo_id = null"))
    expect(kept).toBeGreaterThan(-1)
    expect(kept).toBeLessThan(texts.findIndex((text) => text.startsWith("delete from silabos")))
    expect(texts.some((text) => /delete from (sesiones|mensajes)_ia/.test(text))).toBe(false)
    return statements[kept]!.values.slice(0, 2)
  }

  it("say it was started again and why, in every way of doing it", async () => {
    expect(await endings((work) => work.restartSyllabus(syllabus, "Coordinación lo reinició"))).toEqual(["reiniciado", "Coordinación lo reinició"])
    expect(await endings((work) => work.restartForParallel(PARALLEL))).toEqual(["reiniciado", "cambió el docente del paralelo"])
    expect(await endings((work) => work.restartSentForParallel(PARALLEL))).toEqual(["reiniciado", "Coordinación cambió el código o la jornada del paralelo"])
    expect(await endings((work) => work.regenerate({}, "cambió el periodo académico", true))).toEqual(["reiniciado", "cambió el periodo académico"])
  })

  it("say it was deleted when the process goes away", async () => {
    expect(await endings((work) => processWriteTx(work.executor, () => {}, 0).purge([SYLLABUS]))).toEqual(["eliminado", "Administración eliminó el proceso de sílabos"])
  })
})

describe("InProgressWork generation", () => {
  it("creates the syllabus without answers, whatever the teacher wrote in another subject", async () => {
    const writes: Prisma.Sql[] = []
    const reply = (text: string): unknown[] => {
      if (text.startsWith("select convocatoria.carrera_id::text as career_id")) return [{ career_id: CAREER, period_id: PERIOD }]
      if (text.startsWith("select paralelo.paralelo_id::text as id")) return [{ id: PARALLEL, subject_id: CAREER, code: "A", shift: "matutina", subject: "Cálculo", campus: null, modality: "presencial", teachers: 1 }]
      if (text.startsWith("select asignatura.asignatura_id::text as id")) return [{ id: CAREER, code: "C1", name: "Cálculo", cycle: 1, position: 1, unit: null, credits: "2.00", hours_ac: "1.00", hours_pae: "1.00", hours_aa: "1.00", career_id: CAREER, career_code: "SW", career_name: "Software", cycle_count: 8, faculty_id: null, faculty: null, faculty_logo: null }]
      if (text.startsWith("select codigo_periodo_academico as code")) return [{ code: "2026-1" }]
      return []
    }
    const db = {
      $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => reply((query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)).text.replace(/\s+/g, " ").trim()),
      $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => (writes.push(query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)), 1),
    } as unknown as Db
    const work = new InProgressWork(db, () => {})
    const id = await work.generateForParallel(CONVOCATION, PARALLEL)

    const statements = writes.map((query) => query.text.replace(/\s+/g, " ").trim())
    expect(statements).toEqual([expect.stringMatching(/^insert into silabos /)])
    expect(writes[0].values).toContain(id)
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
      if (text.startsWith("select codigo_periodo_academico as code")) return [{ code: "2026-1" }]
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
    Reflect.set(work, "form", { secciones: [] })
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
      if (text.startsWith("select codigo_periodo_academico as code")) return [{ code: "2026-1" }]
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
    expect(built?.context.scheduled_subject).toEqual({ period: "2026-1", modality: "Presencial" })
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
          backToDraft: true,
        })),
      )
    })
    return world.notifications
  }

  it("con un sílabo avisa de ese sílabo", async () => {
    expect(await noticesFor([SYLLABUS])).toEqual([expect.objectContaining({ userId: TEACHER, title: "Sílabo por corregir", resourceType: "silabo", resourceId: SYLLABUS })])
  })

  it("con varios del mismo cambio manda un solo aviso que los nombra", async () => {
    const notices = await noticesFor([SYLLABUS, OTHER_SYLLABUS])
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({ type: "silabo.devuelto_borrador", title: "Sílabos por corregir", resourceType: "carrera", resourceId: CAREER, periodId: PERIOD })
    expect(notices[0]!.message).toBe("Cálculo y Álgebra. Volvieron a borrador porque cambiaron datos de la malla; se conservó su contenido.")
  })
})

describe("a parallel whose syllabus already has work", () => {
  it("counts only a syllabus with something written or already moved on, not one that was only opened", async () => {
    const { db, statements } = recordingDb(() => [])
    await new InProgressWork(db, () => {}).parallelsWithStartedSyllabus(["0195e7a0-0000-7000-8000-0000000000aa"])
    const text = statements[0]!.text.replace(/\s+/g, " ")
    expect(text).toContain("silabos.estado_silabo != 'sin_iniciar' or silabos.respuestas_silabo <> '{}'::jsonb")
    expect(text).not.toContain("iniciado_en")
  })
})

describe("syllabus generation while the career process is open", () => {
  const SUBJECT = "0195e7a0-0000-7000-8000-00000000000a"
  const parallelOf = (id: string, teachers: number) => ({ id, subject_id: SUBJECT, code: "A", shift: "matutina", subject: "Materia", modality: "presencial", teachers })

  function stubbed() {
    const { db } = recordingDb(() => [])
    const work = new InProgressWork(db, () => {})
    const internals = work as unknown as Record<"convocationPeriod" | "parallelRows" | "generate", (...values: unknown[]) => Promise<unknown>>
    vi.spyOn(internals, "convocationPeriod").mockResolvedValue({ careerId: CAREER, periodId: PERIOD })
    vi.spyOn(internals, "parallelRows").mockResolvedValue([parallelOf("p-teacher", 1), parallelOf("p-alone", 0)])
    const generate = vi.spyOn(internals, "generate").mockResolvedValue(SYLLABUS)
    vi.spyOn(work as unknown as { notifyAssigned: () => Promise<void> }, "notifyAssigned").mockResolvedValue(undefined)
    return { work, generate }
  }

  it("generates every parallel that has its teacher", async () => {
    const { work, generate } = stubbed()
    expect(await work.generateConvocation(CONVOCATION, { skipIncomplete: true })).toBe(1)
    expect(generate.mock.calls.map((call) => (call[2] as { id: string }).id)).toEqual(["p-teacher"])
  })

  it("a confirmed change that redoes the syllabi skips a parallel without a teacher instead of failing", async () => {
    const { work, generate } = stubbed()
    const internals = work as unknown as Record<"count" | "regenerate", (...values: unknown[]) => Promise<unknown>>
    vi.spyOn(internals, "count").mockResolvedValue(1)
    const regenerate = vi.spyOn(internals, "regenerate")
    vi.spyOn(work as unknown as { syllabi: () => Promise<unknown[]> }, "syllabi").mockResolvedValue([])
    await expect(work.replace(true, async () => "hecho", { periodId: PERIOD }, "cambió el periodo académico")).resolves.toBe("hecho")
    expect(regenerate).toHaveBeenCalledWith({ periodId: PERIOD }, "cambió el periodo académico", true)
    expect(generate).not.toHaveBeenCalled()
  })
})

describe("a teacher receives syllabi with the process open", () => {
  const LUIS = "0195e7a0-0000-7000-8000-0000000000b1"
  const DUE_AT = Date.UTC(2027, 1, 19, 28, 59) / 1000

  async function received(run: (work: InProgressWork) => Promise<unknown>, teachers: Record<string, string>) {
    const world = notificationWorld({ users: [recipient(LUIS)], emailEvents: [] })
    const { db } = recordingDb((text) => {
      if (text.includes("from docentes_vigentes_silabo")) return Object.entries(teachers).map(([syllabus_id, user_id]) => ({ syllabus_id, user_id }))
      if (text.startsWith("select silabos.silabo_id::text as id, silabos.convocatoria_carrera_id")) return [syllabusRow]
      return []
    })
    await fakeNotificationTransaction(world, 1_800_000_000, async (scope) => {
      const work = new InProgressWork(db, () => {}, scope)
      const internals = work as unknown as Record<"convocationPeriod" | "parallelRows" | "parallelById" | "generate", (...values: unknown[]) => Promise<unknown>>
      const row = (id: string, code: string) => ({ id, code, subject_id: "m", shift: "matutina", subject: "Cálculo", modality: "presencial", inherited_modality: false, teachers: 1 })
      vi.spyOn(internals, "convocationPeriod").mockResolvedValue({ careerId: CAREER, periodId: PERIOD, dueAt: DUE_AT })
      vi.spyOn(internals, "parallelRows").mockResolvedValue([row("p-1", "A"), row("p-2", "B")].slice(0, Object.keys(teachers).length))
      vi.spyOn(internals, "parallelById").mockResolvedValue(row(PARALLEL, "A"))
      const ids = Object.keys(teachers)
      vi.spyOn(internals, "generate").mockImplementation(async () => ids.shift())
      await run(work)
    })
    return world.notifications.map(({ userId, type, title, message, resourceType, resourceId }) => ({ userId, type, title, message, resourceType, resourceId }))
  }

  it("names the only one and opens it", async () => {
    expect(await received((work) => work.generateConvocation(CONVOCATION, { notifyTeacher: true }), { [SYLLABUS]: LUIS })).toEqual([
      { userId: LUIS, type: "silabo.asignado", title: "Sílabo por elaborar", message: "Cálculo, paralelo A. La entrega vence el 19 de febrero de 2027.", resourceType: "silabo", resourceId: SYLLABUS },
    ])
  })

  it("counts them in a single notice when there are several", async () => {
    expect(await received((work) => work.generateConvocation(CONVOCATION, { notifyTeacher: true }), { [SYLLABUS]: LUIS, [REVISION]: LUIS })).toEqual([
      { userId: LUIS, type: "silabo.asignado", title: "Sílabos por elaborar", message: "Se le asignaron 2 sílabos. La entrega vence el 19 de febrero de 2027.", resourceType: "convocatoria", resourceId: CONVOCATION },
    ])
  })

  it("tells whoever takes over a parallel that already had a syllabus", async () => {
    expect(await received((work) => work.restartForParallel(PARALLEL), { [SYLLABUS]: LUIS })).toEqual([
      { userId: LUIS, type: "silabo.asignado", title: "Sílabo por elaborar", message: "Cálculo, paralelo A. La entrega vence el 19 de febrero de 2027.", resourceType: "silabo", resourceId: SYLLABUS },
    ])
  })
})

describe("the teacher who leaves a parallel", () => {
  const ANA = "0195e7a0-0000-7000-8000-0000000000a1"

  async function told(run: (work: InProgressWork) => Promise<unknown>, syllabi: unknown[] = [syllabusRow]) {
    const world = notificationWorld({ users: [recipient(ANA)], emailEvents: [] })
    const { db } = recordingDb((text) => {
      if (text.startsWith("select silabos.silabo_id::text as id, silabos.convocatoria_carrera_id")) return syllabi
      if (text.startsWith("select asignacion.paralelo_id::text as parallel_id, rol.usuario_id")) return [{ parallel_id: PARALLEL, user_id: ANA }]
      if (text.startsWith("select paralelo.paralelo_id::text as id")) return [{ id: PARALLEL, code: "A", subject: "Cálculo", subject_id: "m", modality: "presencial", teachers: 1 }]
      if (text.startsWith("select convocatoria.carrera_id::text as career_id, proceso")) return [{ career_id: CAREER, period_id: PERIOD, due_at: "1800000000" }]
      return []
    })
    await fakeNotificationTransaction(world, 1_800_000_000, async (scope) => {
      const work = new InProgressWork(db, () => {}, scope)
      vi.spyOn(work, "generateForParallel").mockResolvedValue(REVISION)
      await run(work)
    })
    return world.notifications.map(({ userId, title, message, resourceType, resourceId }) => ({ userId, title, message, resourceType, resourceId }))
  }

  it("learns that someone else has it and that the syllabus was deleted", async () => {
    expect(await told((work) => work.restartForParallel(PARALLEL, ANA))).toEqual([
      { userId: ANA, title: "Proceso de sílabos", message: "Cálculo, paralelo A. El paralelo pasó a otro docente; se eliminó su sílabo.", resourceType: "carrera", resourceId: CAREER },
    ])
  })

  it("learns that it is no longer theirs when it is left without a teacher", async () => {
    expect(await told((work) => work.notifyTeacherLeaving(REVISION))).toEqual([
      { userId: ANA, title: "Proceso de sílabos", message: "Cálculo, paralelo A. El paralelo ya no está a su cargo.", resourceType: "carrera", resourceId: CAREER },
    ])
  })

  it("is not told anything while the parallel has no syllabus in progress", async () => {
    expect(await told((work) => work.restartForParallel(PARALLEL, ANA), [])).toEqual([])
    expect(await told((work) => work.notifyTeacherLeaving(REVISION), [])).toEqual([])
  })
})

describe("notices about something that no longer exists", () => {
  it("go away with the PDF when a syllabus returns to draft, before the PDF itself", async () => {
    const { db, statements } = recordingDb((text) => (text.startsWith("select revision_silabo_id::text as id from revisiones_silabo") ? [{ id: REVISION }] : []))
    await new InProgressWork(db, () => {}).clearHistory([SYLLABUS])
    const deleted = statements.filter(({ kind }) => kind === "execute").map(({ text }) => text)
    const notices = deleted.findIndex((text) => text.startsWith("delete from notificaciones where recurso_id in (select exportacion_silabo_id from exportaciones_silabo"))
    expect(notices).toBeGreaterThan(-1)
    expect(deleted.findIndex((text) => text.startsWith("delete from exportaciones_silabo"))).toBeGreaterThan(notices)
  })
})
