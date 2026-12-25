// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { Db } from "../../prisma/db"
import { templateFormPartsOn, templateFormTxOn } from "./templateFormStore"
import { TEMPLATE_ID } from "./testing"

type Statement = { sql: string; values: unknown[] }

const OBJECT_ID = "01a1c5ba-10b4-7129-925f-c28a94893300"
const OLD_OBJECT_ID = "01a1c5ba-10b4-7129-925f-c28a94893301"

function recordingDb(answers: Record<string, unknown[]> = {}) {
  const statements: Statement[] = []
  const created: unknown[] = []
  const record = (strings: TemplateStringsArray, values: unknown[]) => {
    const sql = strings.join("?").replace(/\s+/g, " ").trim()
    statements.push({ sql, values })
    return sql
  }
  const db = {
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = record(strings, values)
      return Object.entries(answers).find(([start]) => sql.startsWith(start))?.[1] ?? []
    },
    $executeRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => (record(strings, values), 1),
    archivos: { create: async (input: unknown) => void created.push(input) },
  }
  return { db: db as unknown as Db, statements, created }
}

const FORM = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [] }] }
const PARTS_SQL =
  "select plantilla_silabo.formulario_plantilla::text as form, archivos.archivo_id::text as id, archivos.disco as disk, archivos.ruta_archivo as path from plantilla_silabo left join archivos on archivos.archivo_id = plantilla_silabo.documento_archivo_id where plantilla_silabo.plantilla_id = ?::uuid"
const STORED = { id: OLD_OBJECT_ID, disk: "private", path: `plantillas/${TEMPLATE_ID}/${OLD_OBJECT_ID}.docx` }

describe("template form store", () => {
  it("reads the form and the stored document file of the template", async () => {
    const { db, statements } = recordingDb({ select: [{ form: JSON.stringify(FORM), ...STORED }] })

    expect(await templateFormPartsOn(db, TEMPLATE_ID)).toEqual({ formulario: FORM, documento: STORED })
    expect(statements).toEqual([{ sql: PARTS_SQL, values: [TEMPLATE_ID] }])
    expect(await templateFormPartsOn(recordingDb({ select: [{ form: JSON.stringify(FORM), id: null, disk: null, path: null }] }).db, TEMPLATE_ID)).toEqual({ formulario: FORM, documento: null })
    expect(await templateFormPartsOn(recordingDb().db, TEMPLATE_ID)).toBeNull()
  })

  it("locks the template row before reading the form and the document file it replaces", async () => {
    const { db, statements } = recordingDb({ select: [{ form: JSON.stringify(FORM), ...STORED }] })

    expect(await templateFormTxOn(db).lockedTemplate(TEMPLATE_ID)).toEqual({ formulario: FORM, documento: STORED })
    expect(statements).toEqual([{ sql: `${PARTS_SQL} for update of plantilla_silabo`, values: [TEMPLATE_ID] }])
  })

  it("saves only the form column, leaves the modification date to the database and returns what it stored", async () => {
    const { db, statements } = recordingDb({ update: [{ saved: JSON.stringify(FORM) }] })

    expect(await templateFormTxOn(db).saveForm(TEMPLATE_ID, FORM)).toEqual(FORM)
    expect(statements).toEqual([
      { sql: "update plantilla_silabo set formulario_plantilla = ?::jsonb where plantilla_id = ?::uuid returning formulario_plantilla::text as saved", values: [JSON.stringify(FORM), TEMPLATE_ID] },
    ])
  })

  it("records the new file, points the template to it and deletes the other template Word records that no sent or finalized syllabus used, returning them", async () => {
    const old = { id: OLD_OBJECT_ID, disk: "private", path: "plantillas/vieja.docx" }
    const { db, statements, created } = recordingDb({ delete: [old] })
    const tx = templateFormTxOn(db)
    const row = { id: OBJECT_ID, disk: "private", path: "plantillas/x.docx", name: "documento-plantilla.docx", mime: "application/docx", size: 3, sha256: "a".repeat(64), classification: "documento_plantilla", ownerId: null, storedAt: 1_765_000_000 }

    await tx.insertObject(row)
    await tx.saveDocument(TEMPLATE_ID, OBJECT_ID)
    expect(await tx.deleteUnusedDocuments(OBJECT_ID)).toEqual([old])

    expect(created).toEqual([
      {
        data: {
          archivo_id: OBJECT_ID,
          disco: "private",
          ruta_archivo: "plantillas/x.docx",
          nombre_archivo: "documento-plantilla.docx",
          tipo_archivo: "application/docx",
          tamano_bytes: 3n,
          hash_archivo: "a".repeat(64),
          categoria: "documento_plantilla",
          subido_por: null,
          almacenado_en: new Date(1_765_000_000_000),
        },
      },
    ])
    expect(statements).toEqual([
      { sql: "update plantilla_silabo set documento_archivo_id = ?::uuid where plantilla_id = ?::uuid", values: [OBJECT_ID, TEMPLATE_ID] },
      {
        sql: expect.stringMatching(
          /^delete from archivos where categoria = 'documento_plantilla' and archivo_id <> \?::uuid and not exists \(select 1 from revisiones_silabo .*contenido_enviado -> 'word_document' ->> 'id' = archivos\.archivo_id::text end\) and not exists \(select 1 from silabos .*-> 'closed_document' -> 'word_document' ->> 'id' = archivos\.archivo_id::text end\) returning archivo_id::text as id, disco as disk, ruta_archivo as path$/,
        ) as unknown as string,
        values: [OBJECT_ID],
      },
    ])
  })

  it("answers null when the template row is gone", async () => {
    const tx = templateFormTxOn(recordingDb().db)

    expect([await tx.lockedTemplate(TEMPLATE_ID), await tx.saveForm(TEMPLATE_ID, FORM)]).toEqual([null, null])
  })
})
