import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { convocationWriteTx, facultiesWithoutLogo, templateHasDocument } from "./convocationWriteStore"
import { closingDepsOn } from "./processClosingStore"
import { processTx } from "./processQueries"
import { processWriteTx } from "./processWriteStore"

const PROCESS = "01a1c5bc-8107-70ce-b951-112443c38cd1"
const CONVOCATION = "01a2094b-5577-7223-9a53-bc39cda5f7e3"

function recordingDb(reply: (query: Prisma.Sql) => unknown[] = () => []): { db: Db; statements: string[] } {
  const statements: string[] = []
  const record = (query: TemplateStringsArray | Prisma.Sql, values: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)
    statements.push(sql.text.replace(/\s+/g, " ").trim())
    return sql
  }
  const db = {
    $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => reply(record(query, values)),
    $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
      record(query, values)
      return 1
    },
  }
  return { db: db as unknown as Db, statements }
}

const noop = () => {}

describe("process transaction statements", () => {
  it("locks the process row for update before pausing it in two updates", async () => {
    const { db, statements } = recordingDb(() => [{ state: "en_curso" }])
    const tx = processTx(db, noop, 0)
    expect(await tx.lockProcess(PROCESS)).toBe("en_curso")
    await tx.pause(PROCESS)
    expect(statements[0]).toMatch(/from convocatorias_universidad where .* limit 1 for update$/)
    expect(statements[1]).toMatch(/^update convocatorias_universidad set estado_convocatoria_universidad = \$1 where/)
    expect(statements[2]).toMatch(/^update convocatorias_universidad set pausado_en = clock_timestamp\(\) where/)
  })

  it("locks the in-progress process before reading its period", async () => {
    const { db, statements } = recordingDb((query) => (query.text.includes("for update") ? [{ id: PROCESS, periodId: "p" }] : [{ code: "2026-1" }]))
    expect(await processTx(db, noop, 0).lockInProgress()).toEqual({ id: PROCESS, period: "2026-1" })
    expect(statements[0]).toMatch(/estado_convocatoria_universidad in \(\$1, \$2\) limit 1 for update$/)
    expect(statements[1]).toMatch(/from periodos_academicos/)
  })
})

describe("process write transaction statements", () => {
  it("locks the process, its convocations and their syllabi in that order", async () => {
    const { db, statements } = recordingDb((query) =>
      query.text.includes("cantidad_prorrogas")
        ? [{ id: PROCESS, state: "en_curso", periodId: "p", period: null, dueAt: "1800000000", extensions: 1, periodEndsOn: "2026-12-31", finalized: false }]
        : [{ id: CONVOCATION }],
    )
    const tx = processWriteTx(db, noop, 1_800_000_000)
    expect(await tx.lockProcess(PROCESS)).toEqual({
      id: PROCESS,
      state: "en_curso",
      periodId: "p",
      period: "Periodo",
      dueAt: 1_800_000_000,
      extensions: 1,
      periodEndsOn: "2026-12-31",
      finalized: false,
    })
    expect(await tx.lockConvocations(PROCESS)).toEqual([CONVOCATION])
    expect(await tx.lockSyllabi([CONVOCATION])).toEqual([CONVOCATION])
    expect(await tx.lockSyllabi([])).toEqual([])
    expect(statements).toHaveLength(3)
    expect(statements[0]).toMatch(/limit 1 for update of convocatorias_universidad$/)
    expect(statements[1]).toMatch(/from convocatorias_carreras where .* for update$/)
    expect(statements[2]).toMatch(/from silabos where \(silabos\.convocatoria_carrera_id in \(\$1::uuid\) and .*\) for update of silabos$/)
  })

  it("deletes their notices under the institutional reset flag and turns it off before deleting convocations and then the process", async () => {
    const { db, statements } = recordingDb()
    const tx = processWriteTx(db, noop, 1_800_000_000)
    await tx.deleteProcess(PROCESS, [CONVOCATION])
    await tx.deleteProcess(PROCESS, [])
    expect(statements).toEqual([
      "SET LOCAL app.reinicio_institucional = 'on'",
      expect.stringMatching(/^delete from notificaciones where recurso_id in/),
      "SET LOCAL app.reinicio_institucional = 'off'",
      expect.stringMatching(/^delete from convocatorias_carreras where/),
      expect.stringMatching(/^delete from convocatorias_universidad where/),
      "SET LOCAL app.reinicio_institucional = 'on'",
      expect.stringMatching(/^delete from notificaciones where recurso_id in/),
      "SET LOCAL app.reinicio_institucional = 'off'",
      expect.stringMatching(/^delete from convocatorias_universidad where/),
    ])
  })

  it("locks reopened convocations in id order", async () => {
    const { db, statements } = recordingDb(() => [])
    await processWriteTx(db, noop, 1_800_000_000).generateReopened([CONVOCATION])
    expect(statements[0]).toMatch(/order by convocatorias_carreras\.convocatoria_carrera_id asc for update$/)
  })
})

describe("the document of the template", () => {
  it("is the file saved in the template", async () => {
    const saved = recordingDb(() => [{ id: "p" }])
    expect(await templateHasDocument(saved.db)).toBe(true)
    expect(saved.statements).toEqual([expect.stringMatching(/from plantilla_silabo where plantilla_silabo\.documento_archivo_id is not null limit 1$/)])
    expect(await templateHasDocument(recordingDb().db)).toBe(false)
  })
})

describe("the faculties without a logo", () => {
  it("are the active ones whose file is missing or is not a faculty logo", async () => {
    const recorded = recordingDb(() => [{ name: "Educación" }])
    expect(await facultiesWithoutLogo(recorded.db)).toEqual(["Educación"])
    expect(recorded.statements).toEqual([expect.stringMatching(/facultades\.facultad_activa = true and not exists \(.*archivos\.categoria = 'logo_facultad'\)/)])
  })
})

describe("closing transaction statements", () => {
  async function closing(work: (tx: Parameters<Parameters<ReturnType<typeof closingDepsOn>["transaction"]>[0]>[0]) => Promise<unknown>) {
    const recorded = recordingDb(() => [{ id: "s", context: '{"a":1}' }])
    await closingDepsOn(recorded.db, (inner) => inner(recorded.db)).transaction(work as never)
    return recorded.statements
  }

  it("keeps or clears the pause instant when closing the process", async () => {
    const kept = await closing((tx) => tx.closeProcess(PROCESS, true))
    const cleared = await closing((tx) => tx.closeProcess(PROCESS, false))
    expect(kept[0]).not.toMatch(/pausado_en/)
    expect(cleared[0]).toMatch(/pausado_en = null, finalizada_en = clock_timestamp\(\)/)
  })

  it("locks the template, so its Word is not deleted meanwhile, the convocations, where new parallels wait, and then the open syllabi", async () => {
    const statements = await closing((tx) => tx.lockOpenSyllabi(PROCESS))
    expect(statements[0]).toBe("select plantilla_id from plantilla_silabo for share")
    expect(statements[1]).toMatch(/from convocatorias_carreras where convocatoria_universidad_id = \$1::uuid order by convocatoria_carrera_id asc for update$/)
    expect(statements[2]).toMatch(/for update of silabos$/)
  })

  it("keeps in each syllabus who sent it, or else its teacher, and the names of its career and faculty", async () => {
    const [kept] = await closing((tx) => tx.keepClosingFacts(PROCESS))
    expect(kept).toMatch(/docente_cierre_id = coalesce\( ?case when silabos\.estado_silabo in \('en_revision', 'aprobado'\) then \(select revision\.enviado_por .* order by revision\.numero_revision desc limit 1\) end, \(select docente\.usuario_id from docentes_vigentes_silabo docente/)
    expect(kept).toMatch(/jsonb_build_object\('closing', jsonb_build_object\('career', .*, 'faculty', facultad\.nombre_facultad\)\)/)
    expect(kept).toMatch(/estado_convocatoria_carrera <> 'cerrado'$/)
  })
})

describe("convocation transaction statements", () => {
  it("opens a career row already open, locks the process in progress for share and only the convocation row of the joined query", async () => {
    const { db, statements } = recordingDb((query) =>
      query.text.includes("from convocatorias_carreras") ? [{ id: CONVOCATION, careerId: "c", state: "en_curso", processState: "en_curso", dueAt: "1800000000" }] : [{ id: PROCESS, state: "pausado" }],
    )
    const tx = convocationWriteTx(db, noop, 1_800_000_000)
    expect(await tx.lockInProgressProcess()).toEqual({ id: PROCESS, state: "pausado" })
    await tx.createConvocation("c", PROCESS)
    expect((await tx.lockConvocation(CONVOCATION))?.dueAt).toBe(1_800_000_000)
    expect(statements[0]).toMatch(/estado_convocatoria_universidad in \(\$1, \$2\) order by .* limit 1 for share$/)
    expect(statements[1]).toMatch(/^insert into convocatorias_carreras .* values \(\$1::uuid, \$2::uuid, \$3, \$4::uuid\)$/)
    expect(statements[2]).toMatch(/limit 1 for update of convocatorias_carreras$/)
  })
})
