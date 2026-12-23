// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { answeredDocuments, answersTxOn, formQuestion } from "./teacherAnswersStore"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000001"

function recordingDb(reply: (sql: string) => unknown[] = () => []) {
  const statements: { sql: string; values: unknown[] }[] = []
  const record = (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)
    const statement = { sql: sql.text.replace(/\s+/g, " ").trim(), values: sql.values }
    statements.push(statement)
    return statement.sql
  }
  const db = {
    $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => reply(record(query, ...values)),
    $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => (record(query, ...values), 1),
  }
  return { db: db as unknown as Db, statements }
}

const FORM = {
  secciones: [{ clave: "datos", titulo: "Datos", preguntas: [{ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true }] }],
}

describe("teacher answers store", () => {
  it("reads the form of the template", async () => {
    const { db, statements } = recordingDb(() => [{ form: JSON.stringify(FORM) }])

    expect(await answersTxOn(db).templateForm()).toEqual(FORM)
    expect(statements).toEqual([{ sql: "select formulario_plantilla::text as form, concat_ws(':', plantilla_silabo.xmin, plantilla_silabo.ctid, plantilla_silabo.actualizado_en) as version from plantilla_silabo limit 1", values: [] }])
    expect(await answersTxOn(recordingDb().db).templateForm()).toBeNull()
  })

  it("reads the answers of the syllabus", async () => {
    const { db, statements } = recordingDb(() => [{ answers: '{"tema": "Redes"}' }])

    expect(await answersTxOn(db).storedAnswers(SYLLABUS)).toEqual({ tema: "Redes" })
    expect(statements).toEqual([{ sql: "select silabos.respuestas_silabo::text as answers from silabos where silabos.silabo_id = $1::uuid limit 1", values: [SYLLABUS] }])
    expect(await answersTxOn(recordingDb().db).storedAnswers(SYLLABUS)).toEqual({})
  })

  it("sets one key in a single update, keeping the strings and lists as sent", async () => {
    const { db, statements } = recordingDb()

    await answersTxOn(db).saveAnswer(SYLLABUS, "temas", ["  uno ", ""])

    expect(statements).toEqual([
      {
        sql: "update silabos set respuestas_silabo = jsonb_set(respuestas_silabo, array[$1::text], $2::jsonb) where silabos.silabo_id = $3::uuid",
        values: ["temas", '["  uno ",""]', SYLLABUS],
      },
    ])
  })

  it("removes one key in a single update when there is no answer", async () => {
    const { db, statements } = recordingDb()

    await answersTxOn(db).saveAnswer(SYLLABUS, "tema", undefined)

    expect(statements).toEqual([{ sql: "update silabos set respuestas_silabo = respuestas_silabo - $1::text where silabos.silabo_id = $2::uuid", values: ["tema", SYLLABUS] }])
  })

  it("finds a question by key only in a valid form", () => {
    expect(formQuestion(FORM, "tema")).toMatchObject({ clave: "tema", tipo: "corta" })
    expect(formQuestion(FORM, "otra")).toBeNull()
    expect(formQuestion({ secciones: "no" }, "tema")).toBeNull()
    expect(formQuestion(null, "tema")).toBeNull()
  })

  it("replaces every answer in a single update", async () => {
    const { db, statements } = recordingDb()

    await answersTxOn(db).saveAnswers(SYLLABUS, { tema: "Redes" })

    expect(statements).toEqual([{ sql: "update silabos set respuestas_silabo = $1::jsonb where silabos.silabo_id = $2::uuid", values: ['{"tema":"Redes"}', SYLLABUS] }])
  })

  it("draws the answers the form accepts, by question key", async () => {
    const { db } = recordingDb((sql) => (sql.includes("plantilla_silabo") ? [{ form: JSON.stringify(FORM) }] : [{ answers: '{"tema": "Redes", "retirada": "Algo"}' }]))

    expect(await answeredDocuments(answersTxOn(db), SYLLABUS)).toEqual(
      new Map([["tema", { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", singleLine: true, options: [], value: "Redes" } }] }] }]]),
    )
  })
})
