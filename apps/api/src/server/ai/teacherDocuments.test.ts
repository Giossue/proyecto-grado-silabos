// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { Db } from "../../prisma/db"
import { supportDocumentsOn } from "./teacherDocuments"

const outline = {
  resumen: "Cómo se califica.",
  secciones: [{ titulo: "Capítulo 1. Evaluación", desde: 1, hasta: 4, resumen: "Cada parcial." }, { titulo: "Sin páginas", resumen: "Falta." }],
}
const rows = [
  { title: "Perfil de egreso", file: "v-1", disk: "s3", path: "a/vista.pdf", bytes: 2000, outline: null },
  { title: "Reglamento", file: "v-2", disk: "s3", path: "b/r.pdf", bytes: 5000, outline: JSON.stringify(outline) },
]

function dbAnswering(answer: unknown[]) {
  const queries: { sql: string; values: unknown[] }[] = []
  const db = { $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => (queries.push({ sql: strings.join("?"), values }), answer) }
  return { db: db as unknown as Db, queries }
}

describe("the support documents the assistant reads", () => {
  it("lists the documents of the career whose PDF is ready, with their size and the summary of their index", async () => {
    const { db, queries } = dbAnswering(rows)
    const documents = (await supportDocumentsOn(db, "s-1"))!

    expect(documents.list).toEqual([
      { title: "Perfil de egreso", summary: "", bytes: 2000 },
      { title: "Reglamento", summary: "Cómo se califica.", bytes: 5000 },
    ])
    expect(queries[0].values).toEqual(["lista", "s-1"])
    expect(queries[0].sql).toContain("documento.carrera_id = asignatura.carrera_id")
    expect(queries[0].sql).toContain("documento.indice_archivo_id = documento.archivo_id")
  })

  it("is null when the career has none", async () => {
    expect(await supportDocumentsOn(dbAnswering([]).db, "s-1")).toBeNull()
  })

  it("gives the index of a document by its number, leaving out malformed sections", async () => {
    const documents = (await supportDocumentsOn(dbAnswering(rows).db, "s-1"))!
    expect(documents.outline(2)).toEqual([{ title: "Capítulo 1. Evaluación", from: 1, to: 4, summary: "Cada parcial." }])
    expect(documents.outline(1)).toEqual([])
    expect(documents.outline(3)).toEqual([])
  })

  it("opens the PDF of a document from the storage only when it is asked for", async () => {
    const opened: string[] = []
    const documents = (await supportDocumentsOn(dbAnswering(rows).db, "s-1", () => ({ get: async (disk, path) => (opened.push(`${disk}:${path}`), Buffer.from("%PDF")) })))!
    expect(opened).toEqual([])
    expect(await documents.file(2)).toEqual({ fileId: "v-2", pdf: Buffer.from("%PDF") })
    expect(opened).toEqual(["s3:b/r.pdf"])
  })
})
