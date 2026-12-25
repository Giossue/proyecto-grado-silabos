import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { isSyllabusVisibleStatus } from "@silabos/shared/lib/syllabusVisibleStatus"
import { Prisma } from "../../generated/prisma/client"
import { stateFilterSql, visibleStatusScalar, visibleStatusSql } from "./visibleStatus"

/**
 * La proyección vive en SQL, así que se comprueba contra Postgres de verdad: una lista de casos
 * como `values`, sin tablas ni datos de prueba. Si no hay base a mano, la prueba se salta.
 */
type Case = {
  name: string
  state: string
  hasRevision: boolean
  approved: boolean
  verified: boolean
  finalSignature: boolean | null
  teacherSigned: boolean
  correctionStage: string | null
  expected: string
}

const yet = { hasRevision: true, approved: false, verified: false, finalSignature: true, teacherSigned: false, correctionStage: null }
const none = { hasRevision: false, approved: false, verified: false, finalSignature: null, teacherSigned: false, correctionStage: null }

const CASES: Case[] = [
  { name: "sin iniciar", state: "sin_iniciar", ...none, expected: "sin_iniciar" },
  { name: "borrador sin enviar nunca", state: "borrador", ...none, expected: "borrador" },
  { name: "borrador tras reiniciar el proceso, con la revisión vieja ya aprobada y verificada", state: "borrador", ...yet, approved: true, verified: true, expected: "borrador" },
  { name: "enviado, esperando a Coordinación", state: "en_revision", ...yet, expected: "en_coordinacion" },
  { name: "Coordinación aprobó, falta Biblioteca", state: "en_revision", ...yet, approved: true, expected: "en_biblioteca" },
  { name: "Biblioteca verificada pero Coordinación todavía no aprueba", state: "en_revision", ...yet, verified: true, expected: "en_coordinacion" },
  { name: "Coordinación y Biblioteca listas, falta la firma del docente", state: "en_revision", ...yet, approved: true, verified: true, expected: "pendiente_firma_docente" },
  { name: "el docente ya firmó: no se pide una firma hecha", state: "en_revision", ...yet, approved: true, verified: true, teacherSigned: true, expected: "en_revision" },
  { name: "revisión vieja que no espera firma final del docente", state: "en_revision", ...yet, approved: true, verified: true, finalSignature: false, expected: "en_revision" },
  { name: "en revisión sin ninguna revisión: dato incompleto", state: "en_revision", ...none, expected: "en_revision" },
  { name: "corrección pedida por Coordinación", state: "correccion_solicitada", ...yet, correctionStage: "coordinacion", expected: "correccion_coordinacion" },
  { name: "corrección pedida por Biblioteca, tras aprobar Coordinación", state: "correccion_solicitada", ...yet, approved: true, correctionStage: "biblioteca", expected: "correccion_biblioteca" },
  { name: "corrección vieja sin constancia de quién la pidió", state: "correccion_solicitada", ...yet, expected: "correccion_solicitada" },
  { name: "aprobado", state: "aprobado", ...yet, approved: true, verified: true, teacherSigned: true, expected: "aprobado" },
]

const COLUMNS = ["name", "state", "has_revision", "approved", "verified", "final_signature", "teacher_signed", "correction_stage"]
const CASTS = ["text", "text", "boolean", "boolean", "boolean", "boolean", "boolean", "text"]

const expression = visibleStatusSql({
  state: Prisma.raw("caso.state"),
  hasRevision: Prisma.raw("caso.has_revision"),
  approved: Prisma.raw("caso.approved"),
  verified: Prisma.raw("caso.verified"),
  finalSignature: Prisma.raw("caso.final_signature"),
  teacherSigned: Prisma.raw("caso.teacher_signed"),
  correctionStage: Prisma.raw("caso.correction_stage"),
})

function connectionString(): string | null {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  try {
    // vitest corre desde `apps/api`, y la configuración del entorno vive en la raíz del repositorio.
    const file = readFileSync(resolve(process.cwd(), "../../.env.local"), "utf8")
    return /^DATABASE_URL=(.*)$/m.exec(file)?.[1]?.replace(/^["']|["']$/g, "") ?? null
  } catch {
    return null
  }
}

let client: Client | null = null

beforeAll(async () => {
  const url = connectionString()
  if (url === null) return
  const candidate = new Client({ connectionString: url, connectionTimeoutMillis: 2000 })
  try {
    await candidate.connect()
    client = candidate
  } catch {
    await candidate.end().catch(() => {})
  }
})

afterAll(async () => {
  await client?.end().catch(() => {})
})

describe("el estado visible que calcula la base de datos", () => {
  it("dice dónde está el sílabo en cada situación del flujo", async (context) => {
    if (client === null) return context.skip("sin base de datos a mano")
    const values: unknown[] = []
    const rows = CASES.map((item, row) => {
      const fields = [item.name, item.state, item.hasRevision, item.approved, item.verified, item.finalSignature, item.teacherSigned, item.correctionStage]
      return `(${fields.map((field, column) => {
        values.push(field)
        return `$${values.length}${row === 0 ? `::${CASTS[column]}` : ""}`
      })})`
    })
    const result = await client.query(
      `select caso.name, (${expression.text}) as status from (values ${rows.join(", ")}) as caso(${COLUMNS.join(", ")})`,
      values,
    )

    expect(result.rows.map((row) => `${row.name}: ${row.status}`)).toEqual(CASES.map((item) => `${item.name}: ${item.expected}`))
  })

  it("se puede leer sobre las tablas de verdad, uniendo la última revisión", async (context) => {
    if (client === null) return context.skip("sin base de datos a mano")
    const result = await client.query(`select silabos.silabo_id::text as id, ${visibleStatusScalar("silabos").text} as status from silabos limit 20`)

    if (result.rows.length === 0) return context.skip("sin sílabos a mano")
    expect(result.rows.filter((row) => !isSyllabusVisibleStatus(row.status))).toEqual([])
  })

  it("filtra por el estado visible y, con los nombres de siempre, por el estado guardado", async (context) => {
    if (client === null) return context.skip("sin base de datos a mano")
    const connection = client
    const counts = async (value: string): Promise<number> => {
      const filter = stateFilterSql(value, "silabos")
      const { rows } = await connection.query(`select count(*)::int as total from silabos where ${filter.text}`, [...filter.values])
      return rows[0].total
    }
    const stored = async (value: string): Promise<number> => {
      const { rows } = await connection.query("select count(*)::int as total from silabos where estado_silabo = $1", [value])
      return rows[0].total
    }

    // Una dirección guardada con los nombres de siempre sigue filtrando por el estado guardado.
    expect(await counts("en_revision")).toBe(await stored("en_revision"))
    expect(await counts("sin_iniciar")).toBe(await stored("sin_iniciar"))
    // Los tres estados visibles de la revisión reparten exactamente los sílabos en revisión.
    let inReview = 0
    for (const value of ["en_coordinacion", "en_biblioteca", "pendiente_firma_docente"]) inReview += await counts(value)
    expect(inReview).toBe(await stored("en_revision"))
    expect(await counts("inventado")).toBe(0)
  })

  /**
   * El recorrido completo, sobre las tablas de verdad y con sus disparadores puestos: se escribe lo
   * mismo que escribe la aplicación en cada paso y se vuelve atrás al terminar (`rollback`),
   * así la base queda igual que estaba.
   */
  it("acompaña el recorrido completo: devolución de Biblioteca, reenvío, verificación y firma", async (context) => {
    if (client === null) return context.skip("sin base de datos a mano")
    const connection = client
    const scalar = visibleStatusScalar("silabos")
    await connection.query("begin")
    try {
      const { rows: targets } = await connection.query(
        `select silabo_id::text as id from silabos as s
         where not exists (select 1 from revisiones_silabo as r where r.silabo_id = s.silabo_id) limit 1`,
      )
      const { rows: people } = await connection.query("select usuario_id::text as id from usuarios limit 1")
      if (targets.length === 0 || people.length === 0) return context.skip("sin un sílabo sin revisiones a mano")
      const syllabus = targets[0].id as string
      const person = people[0].id as string
      const seen: string[] = []

      const state = async (value: string): Promise<void> => {
        await connection.query("update silabos set estado_silabo = $2 where silabo_id = $1", [syllabus, value])
      }
      const note = async (step: string): Promise<void> => {
        const { rows } = await connection.query(`select ${scalar.text} as status from silabos where silabo_id = $${scalar.values.length + 1}`, [
          ...scalar.values,
          syllabus,
        ])
        seen.push(`${step}: ${rows[0].status}`)
      }
      const send = async (number: number, previous: string | null): Promise<string> => {
        const revision = randomUUID()
        await connection.query(
          `insert into revisiones_silabo (revision_silabo_id, silabo_id, revision_anterior_id, numero_revision, clave_solicitud,
             version_borrador, contenido_enviado, hash_contenido, enviado_por, enviado_en, firma_docente_final)
           values ($1, $2, $3, $4::smallint, gen_random_uuid(), $4::integer, '{}'::jsonb, repeat('a', 64), $5, now(), true)`,
          [revision, syllabus, previous, number, person],
        )
        await state("en_revision")
        return revision
      }
      const giveBack = async (revision: string, stage: string): Promise<void> => {
        await connection.query(
          `update revisiones_silabo set correccion_justificacion = 'prueba', correccion_etapa = $2,
             correccion_solicitada_por = $3, correccion_solicitada_en = now() where revision_silabo_id = $1`,
          [revision, stage, person],
        )
        await state("correccion_solicitada")
      }
      const approve = async (revision: string): Promise<void> => {
        await connection.query(
          `insert into aprobaciones_silabo (aprobacion_id, revision_silabo_id, clave_solicitud, hash_contenido, aprobado_por, aprobado_en)
           values (gen_random_uuid(), $1, gen_random_uuid(), repeat('a', 64), $2, now())`,
          [revision, person],
        )
        // Al aprobar, Coordinación deja el envío a Biblioteca pendiente de verificar.
        await connection.query("insert into envios_biblioteca (envio_biblioteca_id, revision_silabo_id) values (gen_random_uuid(), $1)", [revision])
      }

      await state("borrador")
      await note("borrador")

      const first = await send(1, null)
      await note("enviado")
      await giveBack(first, "coordinacion")
      await note("Coordinación devuelve")

      const second = await send(2, first)
      await note("reenviado")
      await approve(second)
      await note("Coordinación aprueba")
      await giveBack(second, "biblioteca")
      await note("Biblioteca devuelve")

      const third = await send(3, second)
      await note("reenviado otra vez")
      await approve(third)
      await note("Coordinación aprueba otra vez")
      await connection.query("update envios_biblioteca set verificado_por = $2, verificado_en = now() where revision_silabo_id = $1", [third, person])
      await note("Biblioteca verifica")
      await connection.query(
        `insert into firmas_silabo (firma_silabo_id, silabo_id, revision_silabo_id, firmado_como, usuario_id, declaracion_firmada,
           firma_cms, nombre_en_certificado, numero_certificado, entidad_emisora, certificado_valido_hasta, firmado_en)
         values (gen_random_uuid(), $1, $2, 'docente', $3, 'prueba', 'prueba', 'Prueba', '1', 'Prueba', now() + interval '1 year', now())`,
        [syllabus, third, person],
      )
      await state("aprobado")
      await note("el docente firma")

      expect(seen).toEqual([
        "borrador: borrador",
        "enviado: en_coordinacion",
        "Coordinación devuelve: correccion_coordinacion",
        "reenviado: en_coordinacion",
        "Coordinación aprueba: en_biblioteca",
        "Biblioteca devuelve: correccion_biblioteca",
        "reenviado otra vez: en_coordinacion",
        "Coordinación aprueba otra vez: en_biblioteca",
        "Biblioteca verifica: pendiente_firma_docente",
        "el docente firma: aprobado",
      ])
    } finally {
      await connection.query("rollback")
    }
  })

  it("no disfraza de nada conocido un estado guardado que no esperamos", async (context) => {
    if (client === null) return context.skip("sin base de datos a mano")
    const result = await client.query(
      `select (${expression.text}) as status from (values ('x'::text, 'inventado'::text, true, true, true, true, false, null::text)) as caso(${COLUMNS.join(", ")})`,
    )

    expect(result.rows[0].status).toBe("inventado")
  })
})
