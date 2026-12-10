import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { TRANSACTION_OPTIONS } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { createDraftFieldStore, draftTx, syllabusFacts } from "./draftFieldStore"
import { createDraftStartStore, draftStartTx } from "./draftStartStore"
import { authoredBySql } from "./syllabusSql"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000001"
const FIELD = "0195e7a0-0000-7000-8000-000000000002"

function recordingDb(reply: (query: Prisma.Sql) => unknown[] = () => []) {
  const queries: Prisma.Sql[] = []
  const record = (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)
    queries.push(sql)
    return sql
  }
  const db = {
    $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => reply(record(query, ...values)),
    $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => (record(query, ...values), 1),
  }
  return { db: db as unknown as Db, queries }
}

const text = (query: Prisma.Sql) => query.text.replace(/\s+/g, " ").trim()

describe("draft field store", () => {
  it("locks the live syllabus row with for update and reads its subject", async () => {
    const { db, queries } = recordingDb(() => [{ id: SYLLABUS, state: "sin_iniciar", version: 3, subjectId: "s", started: true }])
    expect(await draftTx(db).lockSyllabus(SYLLABUS)).toEqual({ id: SYLLABUS, state: "sin_iniciar", version: 3, subjectId: "s", started: true })
    expect(queries).toHaveLength(1)
    expect(text(queries[0])).toMatch(/^select silabos\.silabo_id as id, .* from silabos where silabos\.silabo_id = \$1::uuid and exists \(.*\) limit 1 for update$/)
    expect(queries[0].values).toEqual([SYLLABUS])
  })

  it("lets a teacher who is no longer on the parallel see only the syllabi they wrote or sent, with the same authorship rule as copying", async () => {
    const { db, queries } = recordingDb(() => [])
    await syllabusFacts(db, SYLLABUS, "teacher-a")

    expect(queries).toHaveLength(1)
    const facts = text(queries[0]).replace(/\$\d+/g, "$")
    expect(facts).toContain(`${text(authoredBySql("teacher-a")).replace(/\$\d+/g, "$")} as "writtenByUser"`)
    expect(facts).not.toContain("not exists (select 1 from revisiones_silabo cualquiera")
  })

  it("updates an existing value in place and inserts a missing one, both with the fingerprint of the field definition", async () => {
    const existing = recordingDb((query) => (query.text.includes("select valores_campo.valor_campo_id") ? [{ id: "v1" }] : []))
    await draftTx(existing.db).saveValue(SYLLABUS, FIELD, { type: "doc" }, "new-id", "huella")
    expect(existing.queries.map(text).map((sql) => sql.split(" ")[0])).toEqual(["select", "update"])
    expect(text(existing.queries[1])).toBe("update valores_campo set valor_campo = $1::jsonb, huella_definicion_campo = $2 where valores_campo.valor_campo_id = $3::uuid")
    expect(existing.queries[1].values).toEqual(['{"type":"doc"}', "huella", "v1"])
    const missing = recordingDb()
    await draftTx(missing.db).saveValue(SYLLABUS, FIELD, { type: "doc" }, "new-id", "huella")
    expect(text(missing.queries[1])).toMatch(/^insert into valores_campo \(valor_campo_id, silabo_id, definicion_campo_id, valor_campo, huella_definicion_campo\)/)
    expect(missing.queries[1].values).toEqual(["new-id", SYLLABUS, FIELD, '{"type":"doc"}', "huella"])
  })

  it("picks the previous period's syllabus whatever the template date and says whether the template stayed the same since it started", async () => {
    const { db, queries } = recordingDb(() => [{ id: "previo", unchanged: false }])
    expect(await draftStartTx(db).previousPeriodSource(SYLLABUS, "asignatura", "docente", "2026-12-01 10:00:00+00")).toEqual({ id: "previo", templateUnchanged: false })
    const sql = text(queries[0])
    expect(sql).toMatch(/^select silabos\.silabo_id::text as id, \(\$1::timestamptz is null or \$2::timestamptz <= silabos\.iniciado_en\) as unchanged from silabos /)
    expect(sql.slice(sql.indexOf(" where "))).not.toContain("timestamptz")
    expect(sql).toContain("order by silabos.iniciado_en desc limit 1")
    expect(sql).toContain("ultima.enviado_por = $")
    expect(sql).toContain("ultima.numero_revision = (select max(otra.numero_revision) from revisiones_silabo otra where otra.silabo_id = silabos.silabo_id)")
    expect(sql).toContain("(silabos.guardado_en is null or silabos.guardado_en <= ultima.enviado_en)")
    expect(sql).toContain("greatest(asignacion.asignado_en, date_trunc('second', asignacion.actualizado_en)) <= silabos.iniciado_en")
    expect(sql).not.toContain("cualquiera")
    expect(await draftStartTx(recordingDb().db).previousPeriodSource(SYLLABUS, "asignatura", "docente", null)).toBeNull()
  })

  it("reads every value of the previous syllabus with its field key, whether its definition is live, the fingerprint it was written with and that definition", async () => {
    const { db, queries } = recordingDb(() => [{ fieldId: FIELD, key: "metodologia", live: true, value: '{"type":"doc"}', fingerprint: "huella", definition: '{"type":"doc","content":[]}' }])
    expect(await draftStartTx(db).previousValues(SYLLABUS)).toEqual([{ fieldId: FIELD, key: "metodologia", live: true, value: { type: "doc" }, fingerprint: "huella", definition: { type: "doc", content: [] } }])
    const sql = text(queries[0])
    expect(sql).toContain("campos_plantilla.clave_campo_plantilla as key")
    expect(sql).toContain("valores_campo.huella_definicion_campo as fingerprint, definiciones_campo.contenido_definicion_campo::text as definition")
    expect(sql).toContain("where valores_campo.silabo_id = $1::uuid")
    expect(sql).toMatch(/order by live desc, valores_campo\.actualizado_en desc, valores_campo\.valor_campo_id desc$/)
    expect(queries[0].values).toEqual([SYLLABUS])
  })

  it("opening a syllabus fixes when it was prepared but keeps its state", async () => {
    const { db, queries } = recordingDb()
    await draftStartTx(db).start(SYLLABUS, 1_800_000_000)
    expect(queries).toHaveLength(1)
    expect(text(queries[0])).toBe("update silabos set iniciado_en = to_timestamp($1), guardado_en = to_timestamp($2), version_borrador = 1 where silabos.silabo_id = $3::uuid")
    expect(text(queries[0])).not.toContain("estado_silabo")
  })

  it("saves the draft version together with the state the save leaves", async () => {
    const { db, queries } = recordingDb()
    await draftTx(db).saveDraft(SYLLABUS, 2, 1_800_000_000, "borrador")
    expect(text(queries[0])).toBe("update silabos set estado_silabo = $1, version_borrador = $2, guardado_en = to_timestamp($3) where silabos.silabo_id = $4::uuid")
    expect(queries[0].values[0]).toBe("borrador")
    expect(queries[0].values[1]).toBe(2)
  })

  it("skips the delete when there are no fields to drop", async () => {
    const { db, queries } = recordingDb()
    await draftStartTx(db).deleteValues(SYLLABUS, [])
    expect(queries).toEqual([])
  })

  it("runs the field transaction with the shared transaction options", async () => {
    const calls: unknown[] = []
    const { db } = recordingDb()
    const prisma = { $transaction: async (work: (tx: Db) => Promise<unknown>, options: unknown) => (calls.push(options), work(db)) } as unknown as PrismaService
    await createDraftFieldStore(prisma).transaction(async (tx) => tx.lockSyllabus(SYLLABUS))
    expect(calls).toEqual([TRANSACTION_OPTIONS])
  })

  it("reads the faculty logo of a starting syllabus on the transaction's connection, never on the global client", async () => {
    const faculty = "0195e7a0-0000-7000-8000-000000000003"
    const inside = recordingDb((query) => (query.text.includes("from facultades") ? [{ id: faculty, has_logo: false, disk: null, path: null, classification: null }] : []))
    const global = async () => {
      throw new Error("global client used inside the transaction")
    }
    const prisma = { $queryRaw: global, $executeRaw: global, $transaction: async (work: (tx: Db) => Promise<unknown>) => work(inside.db) } as unknown as PrismaService
    const found = await createDraftStartStore(prisma).transaction((tx) => tx.logos.faculty(faculty))
    expect(found).toEqual({ id: faculty, logo: null })
    expect(inside.queries.map(text)).toEqual([expect.stringMatching(/^select facultades\.facultad_id::text as id, .* from facultades left join archivos /)])
    expect(inside.queries[0].values).toEqual([faculty])
  })

  it("lets the draft transaction read the form and write one answer of the syllabus", async () => {
    const { db, queries } = recordingDb()
    const tx = draftTx(db)
    await tx.templateForm?.()
    await tx.saveAnswer?.(SYLLABUS, "tema", "Redes")

    expect(queries.map(text)).toEqual([
      "select formulario_plantilla::text as form from plantilla_silabo limit 1",
      "update silabos set respuestas_silabo = jsonb_set(respuestas_silabo, array[$1::text], $2::jsonb) where silabos.silabo_id = $3::uuid",
    ])
  })
})
