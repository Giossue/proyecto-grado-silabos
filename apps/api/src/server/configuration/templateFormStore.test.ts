// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { Db } from "../../prisma/db"
import { templateFormPartsOn, templateFormTxOn } from "./templateFormStore"
import { TEMPLATE_ID } from "./testing"

type Statement = { sql: string; values: unknown[] }

function recordingDb(answers: Record<string, unknown[]> = {}) {
  const statements: Statement[] = []
  const db = {
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join("?").replace(/\s+/g, " ").trim()
      statements.push({ sql, values })
      return Object.entries(answers).find(([start]) => sql.startsWith(start))?.[1] ?? []
    },
  }
  return { db: db as unknown as Db, statements }
}

const FORM = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [] }] }
const DOCUMENT = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hola " }] }] }

describe("template form store", () => {
  it("reads the form and the document of the template", async () => {
    const { db, statements } = recordingDb({ select: [{ form: JSON.stringify(FORM), document: JSON.stringify(DOCUMENT) }] })

    expect(await templateFormPartsOn(db, TEMPLATE_ID)).toEqual({ formulario: FORM, documento: DOCUMENT })
    expect(statements).toEqual([
      { sql: "select formulario_plantilla::text as form, documento_plantilla::text as document from plantilla_silabo where plantilla_id = ?::uuid", values: [TEMPLATE_ID] },
    ])
    expect(await templateFormPartsOn(recordingDb().db, TEMPLATE_ID)).toBeNull()
  })

  it("locks the template row before reading the form the document is checked against", async () => {
    const { db, statements } = recordingDb({ select: [{ form: JSON.stringify(FORM) }] })

    expect(await templateFormTxOn(db).lockedForm(TEMPLATE_ID)).toEqual(FORM)
    expect(statements).toEqual([{ sql: "select formulario_plantilla::text as form from plantilla_silabo where plantilla_id = ?::uuid for update", values: [TEMPLATE_ID] }])
  })

  it("saves only the form column, leaves the modification date to the database and returns what it stored", async () => {
    const { db, statements } = recordingDb({ update: [{ saved: JSON.stringify(FORM) }] })

    expect(await templateFormTxOn(db).saveForm(TEMPLATE_ID, FORM)).toEqual(FORM)
    expect(statements).toEqual([
      { sql: "update plantilla_silabo set formulario_plantilla = ?::jsonb where plantilla_id = ?::uuid returning formulario_plantilla::text as saved", values: [JSON.stringify(FORM), TEMPLATE_ID] },
    ])
  })

  it("saves only the document column, leaves the modification date to the database and returns what it stored", async () => {
    const { db, statements } = recordingDb({ update: [{ saved: JSON.stringify(DOCUMENT) }] })

    expect(await templateFormTxOn(db).saveDocument(TEMPLATE_ID, DOCUMENT)).toEqual(DOCUMENT)
    expect(statements).toEqual([
      { sql: "update plantilla_silabo set documento_plantilla = ?::jsonb where plantilla_id = ?::uuid returning documento_plantilla::text as saved", values: [JSON.stringify(DOCUMENT), TEMPLATE_ID] },
    ])
  })

  it("answers null when the template row is gone", async () => {
    const tx = templateFormTxOn(recordingDb().db)

    expect([await tx.lockedForm(TEMPLATE_ID), await tx.saveForm(TEMPLATE_ID, FORM), await tx.saveDocument(TEMPLATE_ID, DOCUMENT)]).toEqual([null, null, null])
  })
})
