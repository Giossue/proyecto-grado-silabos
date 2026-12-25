import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { TRANSACTION_OPTIONS } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { createDraftFieldStore, draftTx, identificationSource, syllabusFacts } from "./draftFieldStore"
import { createDraftStartStore, draftStartTx } from "./draftStartStore"
import { authoredBySql } from "./syllabusSql"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000001"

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

  it("starts from what that teacher wrote before of the same subject: this period's copy, then the last closed syllabus, then an older copy", async () => {
    const { db, queries } = recordingDb(() => [{ answers: '{"tema":"Redes"}', form: '{"secciones":[]}', sameProcess: false }])
    expect(await draftStartTx(db).previousAnswers(SYLLABUS, "docente")).toEqual({ answers: { tema: "Redes" }, form: { secciones: [] }, sameProcess: false })
    const sql = text(queries[0])
    expect(sql).toContain("case when version.convocatoria_carrera_id = propio.convocatoria_carrera_id then 0 else 2 end as orden")
    expect(sql).toMatch(/version\.usuario_id = \$\d+::uuid and version\.motivo = 'cambio_docente'/)
    expect(sql).toContain("silabos.iniciado_en is not null and silabos.respuestas_silabo <> '{}'::jsonb and convocatoria.estado_convocatoria_carrera = 'cerrado'")
    expect(sql).toMatch(/order by orden, mismo_paralelo desc, misma_materia desc, momento desc limit 1$/)
    expect(sql).toContain("ultima.enviado_por = $")
    expect(sql).toContain("ultima.numero_revision = (select max(otra.numero_revision) from revisiones_silabo otra where otra.silabo_id = silabos.silabo_id)")
    expect(sql).toContain("(silabos.guardado_en is null or silabos.guardado_en <= ultima.enviado_en)")
    expect(sql).toContain("greatest(asignacion.asignado_en, date_trunc('second', asignacion.actualizado_en)) <= silabos.iniciado_en")
    expect(sql).not.toContain("cualquiera")
    expect(await draftStartTx(recordingDb().db).previousAnswers(SYLLABUS, "docente")).toBeNull()
  })

  it("keeps the whole syllabus before a long answer is erased, and otherwise only once per hour of work", async () => {
    const erased = recordingDb()
    await draftTx(erased.db).keepProgress(SYLLABUS, 1_800_000_000, "docente", true)
    expect(erased.queries.map((query) => text(query).split(" ").slice(0, 3).join(" "))).toEqual(["insert into versiones_silabo", "delete from versiones_silabo"])
    expect(erased.queries[0].values).toEqual(expect.arrayContaining(["respuesta_borrada", "docente"]))

    const writing = recordingDb()
    await draftTx(writing.db).keepProgress(SYLLABUS, 1_800_000_000, "docente", false)
    expect(writing.queries.map((query) => text(query).split(" ").slice(0, 3).join(" "))).toEqual(["insert into versiones_silabo", "delete from versiones_silabo"])
    expect(text(writing.queries[0])).toContain("- interval '1 hour'")
    expect(writing.queries[0].values).toContain("docente")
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
    await tx.templateForm()
    await tx.saveAnswer(SYLLABUS, "tema", "Redes")

    expect(queries.map(text)).toEqual([
      "select formulario_plantilla::text as form, concat_ws(':', plantilla_silabo.xmin, plantilla_silabo.ctid, plantilla_silabo.actualizado_en) as version from plantilla_silabo limit 1",
      "update silabos set respuestas_silabo = jsonb_set(respuestas_silabo, array[$1::text], $2::jsonb) where silabos.silabo_id = $3::uuid",
    ])
  })
  it("shows in the identification card what the teacher answered, and nothing for what is missing", async () => {
    const form = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [
      { clave: "nombre_campus", nombre: "Campus", tipo: "opciones", obligatoria: true, ajustes: { opciones: ["Matriz"] } },
      { clave: "formacion_docente", nombre: "Formación", tipo: "parrafo", obligatoria: true },
    ] }] }
    const answers = { nombre_campus: "Matriz", formacion_docente: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Magíster" }] }] }, correquisitos_asignatura: "MAT-201" }
    const { db, queries } = recordingDb((query) => (query.text.includes("formulario_plantilla") ? [{ form: JSON.stringify(form) }] : query.text.includes("respuestas_silabo") ? [{ answers: JSON.stringify(answers) }] : []))

    expect(await identificationSource(db, SYLLABUS)).toMatchObject({ campus: "Matriz", formation: "Magíster", corequisites: null })
    expect(queries.map(text).filter((sql) => /valores_campo|campos_plantilla/.test(sql))).toEqual([])
  })
})
