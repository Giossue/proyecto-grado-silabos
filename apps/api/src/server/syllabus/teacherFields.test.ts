import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { storedForm } from "../configuration/formTemplate"
import { COREQUISITES_FIELD, documentText, FORMATION_FIELD, joinedDocuments, withCarriedAnswers } from "./teacherFields"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000001"
const EMPTY = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" } }] }

function paragraphs(...lines: string[]) {
  return { type: "doc", content: lines.map((line) => (line === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: line }] })) }
}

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

const formOf = (...questions: Array<[clave: string, tipo?: string]>) =>
  storedForm({ secciones: [{ clave: "datos", titulo: "Datos", preguntas: questions.map(([clave, tipo = "parrafo"]) => ({ clave, nombre: clave, tipo, obligatoria: true, ia_puede_leer: false })) }] })

describe("the text of a teacher field", () => {
  it("is what the document says, or nothing", () => {
    expect(documentText(paragraphs("Ingeniera en Sistemas", "", "Magíster en Redes"))).toBe("Ingeniera en Sistemas\n\nMagíster en Redes")
    expect(documentText({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: [{ const: "Laguacoto", title: "Laguacoto" }], value: "Laguacoto" } }] }] })).toBe("Laguacoto")
    expect(documentText(EMPTY)).toBe("")
    expect(documentText(null)).toBe("")
  })

  it("joins the texts of several teachers one below the other without repeating them", () => {
    expect(joinedDocuments([paragraphs("Magíster"), paragraphs(" "), paragraphs("Magíster"), paragraphs("Doctor")])).toEqual(paragraphs("Magíster", "", "Doctor"))
    expect(documentText(joinedDocuments([paragraphs("Magíster"), paragraphs("Doctor")]))).toBe("Magíster\n\nDoctor")
    expect(joinedDocuments([EMPTY])).toBeNull()
  })
})

describe("carry over of the teacher's paragraphs", () => {
  const teachers = (query: Prisma.Sql) => text(query).startsWith("select docentes_vigentes_silabo.usuario_id")
  const lookup = (query: Prisma.Sql) => text(query).includes("order by silabos.guardado_en desc")

  it("fills an unanswered paragraph with what each current teacher last wrote for that same question, joined", async () => {
    const { db, queries } = recordingDb((query) => {
      if (teachers(query)) return [{ id: "t1" }, { id: "t2" }]
      return lookup(query) ? [{ value: JSON.stringify(paragraphs(query.values.includes("t1") ? "Magíster" : "Doctor")) }] : []
    })

    expect(await withCarriedAnswers(db, SYLLABUS, formOf(["perfil"], ["tema", "corta"]), { tema: "Redes" })).toEqual({ tema: "Redes", perfil: paragraphs("Magíster", "", "Doctor") })
    const lookups = queries.filter(lookup)
    expect(lookups.map((query) => query.values[0])).toEqual(["perfil", "perfil"])
    const sql = text(lookups[0])
    expect(sql).toContain("select (silabos.respuestas_silabo -> $1::text)::text as value from silabos")
    expect(sql).toContain("silabos.silabo_id <> $3::uuid")
    expect(sql).toContain("ultima.enviado_por = $4::uuid")
    expect(sql).toContain("greatest(asignacion.asignado_en, date_trunc('second', asignacion.actualizado_en)) <= silabos.iniciado_en")
    expect(sql).not.toContain("valores_campo")
  })

  it("never carries the formation or the corequisites, which the teacher writes in each syllabus, nor a paragraph already answered", async () => {
    const { db, queries } = recordingDb((query) => (teachers(query) ? [{ id: "t1" }] : [{ value: JSON.stringify(paragraphs("Otra")) }]))
    const held = { perfil: paragraphs("Propia") }

    expect(await withCarriedAnswers(db, SYLLABUS, formOf(["perfil"], [FORMATION_FIELD], [COREQUISITES_FIELD], ["tema", "corta"]), held)).toEqual(held)
    expect(queries).toEqual([])
  })

  it("leaves the question without an answer when no current teacher wrote it before or it was not a paragraph", async () => {
    const none = recordingDb((query) => (teachers(query) ? [{ id: "t1" }] : []))
    expect(await withCarriedAnswers(none.db, SYLLABUS, formOf(["perfil"]), {})).toEqual({})
    const short = recordingDb((query) => (teachers(query) ? [{ id: "t1" }] : [{ value: '"Redes"' }]))
    expect(await withCarriedAnswers(short.db, SYLLABUS, formOf(["perfil"]), {})).toEqual({})
  })
})
