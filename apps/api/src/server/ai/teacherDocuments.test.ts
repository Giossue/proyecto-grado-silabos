// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { Db } from "../../prisma/db"
import { MAX_HITS, searchTerms, supportDocumentsOn } from "./teacherDocuments"

describe("the words of a document search", () => {
  it("joins the words with OR, without accents or punctuation and without repeating them", () => {
    expect(searchTerms("¿Evaluación del EXAMEN final? examen, año")).toBe("evaluacion | del | examen | final | ano")
  })

  it("drops one-letter words and keeps at most twelve", () => {
    expect(searchTerms("a y o")).toBe("")
    expect(searchTerms(Array.from({ length: 20 }, (_, index) => `palabra${index}`).join(" ")).split(" | ")).toHaveLength(12)
  })
})

const PROFILE = "d1000000-0000-4000-8000-000000000001"
const RULES = "d1000000-0000-4000-8000-000000000002"
const career = [{ id: "c1000000-0000-4000-8000-000000000001" }]
const listed = [
  { id: PROFILE, title: "Perfil de egreso", pages: 3 },
  { id: RULES, title: "Reglamento de evaluación", pages: 34 },
]

function dbAnswering(...answers: unknown[][]) {
  const queries: { sql: string; values: unknown[] }[] = []
  const db = {
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      queries.push({ sql: strings.join("?"), values })
      return answers.shift() ?? []
    },
  }
  return { db: db as unknown as Db, queries }
}

const byWordsOnly = async () => null

const fragment = (id: string, position: number) => ({ id, position, page: Math.ceil(position / 2), section: `S${position}`, text: `${id === RULES ? "R" : "P"}${position}` })

describe("the support documents the assistant reads", () => {
  it("numbers the documents with their page count in the order they arrive, counting only the fragments of the current file", async () => {
    const { db, queries } = dbAnswering(career, listed)

    const documents = await supportDocumentsOn(db, "s-1")

    expect(documents?.list).toEqual([
      { title: "Perfil de egreso", pages: 3 },
      { title: "Reglamento de evaluación", pages: 34 },
    ])
    expect(queries[1].sql).toContain("fragmento.archivo_id = documento.archivo_id")
    expect(queries[1].sql).toContain("documento.lectura_ia_activa")
  })

  it("is null when the career has no document with text", async () => {
    expect(await supportDocumentsOn(dbAnswering(career, []).db, "s-1")).toBeNull()
  })

  it("brings the eight fragments closest in meaning to the query, with their section and only from the career's readable documents", async () => {
    const hits = [fragment(RULES, 5), fragment(PROFILE, 1), fragment("d1000000-0000-4000-8000-000000000009", 4)]
    const { db, queries } = dbAnswering(career, listed, hits, [])
    const asked: string[] = []
    const documents = (await supportDocumentsOn(db, "s-1", async (query) => (asked.push(query), [0.5, -0.25])))!

    const found = await documents.search("¿cuántas faltas puede tener?")

    expect(MAX_HITS).toBe(8)
    expect(asked).toEqual(["¿cuántas faltas puede tener?"])
    expect(queries[2].sql).toContain("order by fragmento.vector_fragmento <=>")
    expect(queries[2].sql).toContain("documento.carrera_id = ?::uuid and documento.lectura_ia_activa")
    expect(queries[2].sql).toContain("documento.archivo_id = fragmento.archivo_id")
    expect(queries[2].values).toEqual([career[0].id, "[0.5,-0.25]", MAX_HITS])
    expect(found).toEqual([
      { number: 2, title: "Reglamento de evaluación", section: "S5", page: 3, text: "R5" },
      { number: 1, title: "Perfil de egreso", section: "S1", page: 1, text: "P1" },
    ])
  })

  it("mixes in by words the fragments that still have no vector, without leaving them for the end", async () => {
    const { db, queries } = dbAnswering(career, listed, [fragment(RULES, 5), fragment(RULES, 9)], [fragment(PROFILE, 2)], [fragment(PROFILE, 1), fragment(PROFILE, 2)])
    const documents = (await supportDocumentsOn(db, "s-1", async () => [1]))!

    const found = await documents.search("perfil")

    expect(queries[3].sql).toContain("fragmento.vector_fragmento is null or not")
    expect(queries[3].values).toContain(true)
    expect(found.map((hit) => hit.text)).toEqual(["R5", "P1\n\nP2", "R9"])
  })

  it("searches by words when there is no vector for the query, giving each fragment with the one before and after it and joining those that touch", async () => {
    const hits = [fragment(RULES, 5), fragment(PROFILE, 1), fragment(RULES, 8), fragment(RULES, 12), fragment(RULES, 13), fragment("d1000000-0000-4000-8000-000000000009", 4)]
    const around = [4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 6].map((position) => fragment(RULES, position)).concat([fragment(PROFILE, 1), fragment(PROFILE, 2)])
    const { db, queries } = dbAnswering(career, listed, hits, around)
    const documents = (await supportDocumentsOn(db, "s-1", byWordsOnly))!

    const found = await documents.search("evaluación parcial")

    expect(queries[2].values).toContain(MAX_HITS)
    expect(queries[2].values).toContain(false)
    expect(queries[3].sql).toContain("documento.archivo_id = fragmento.archivo_id")
    expect(found).toEqual([
      { number: 2, title: "Reglamento de evaluación", section: "S5", page: 3, text: "R4\n\nR5\n\nR6\n\nR7\n\nR8\n\nR9" },
      { number: 1, title: "Perfil de egreso", section: "S1", page: 1, text: "P1\n\nP2" },
      { number: 2, title: "Reglamento de evaluación", section: "S12", page: 6, text: "R11\n\nR12\n\nR13\n\nR14" },
    ])
  })

  it("does not search by words when the query has none", async () => {
    const { db, queries } = dbAnswering(career, listed)
    const documents = (await supportDocumentsOn(db, "s-1", byWordsOnly))!

    expect(await documents.search("¿?")).toEqual([])
    expect(queries).toHaveLength(2)
  })

  it("reads the outline of a document by its number, only when it was made from its current file, leaving out malformed sections", async () => {
    const sections = [
      { titulo: "Capítulo 1. Evaluación", desde: 1, hasta: 4, resumen: "Cómo se califica cada parcial." },
      { titulo: "Sin páginas", resumen: "Falta desde y hasta." },
      { titulo: "Capítulo 2. Recuperación", desde: 5, hasta: 9, resumen: "Quién rinde el examen de recuperación." },
    ]
    const { db, queries } = dbAnswering(career, listed, [{ sections: JSON.stringify(sections) }], [])
    const documents = (await supportDocumentsOn(db, "s-1"))!

    expect(await documents.outline(2)).toEqual([
      { title: "Capítulo 1. Evaluación", from: 1, to: 4, summary: "Cómo se califica cada parcial." },
      { title: "Capítulo 2. Recuperación", from: 5, to: 9, summary: "Quién rinde el examen de recuperación." },
    ])
    expect(queries[2].values).toContain(RULES)
    expect(queries[2].sql).toContain("documento.indice_archivo_id = documento.archivo_id")
    expect(await documents.outline(1)).toEqual([])
    expect(await documents.outline(3)).toEqual([])
    expect(queries).toHaveLength(4)
  })

  it("reads the pages of a document by its number, each with its fragments in order separated by a blank line", async () => {
    const rows = [
      { page: 12, text: "Artículo 30." },
      { page: 12, text: "Artículo 31." },
      { page: 14, text: "Artículo 35." },
    ]
    const { db, queries } = dbAnswering(career, listed, rows)
    const documents = (await supportDocumentsOn(db, "s-1"))!

    expect(await documents.pages(2, 12, 14)).toEqual([
      { page: 12, text: "Artículo 30.\n\nArtículo 31." },
      { page: 14, text: "Artículo 35." },
    ])
    expect(queries[2].values).toEqual(expect.arrayContaining([RULES, 12, 14]))
    expect(queries[2].sql).toContain("documento.archivo_id = fragmento.archivo_id")
    expect(await documents.pages(0, 1, 2)).toEqual([])
    expect(queries).toHaveLength(3)
  })
})
