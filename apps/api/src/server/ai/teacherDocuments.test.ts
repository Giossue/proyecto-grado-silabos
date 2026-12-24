// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { Db } from "../../prisma/db"
import { supportDocumentsOn } from "./teacherDocuments"

const outline = {
  resumen: "Cómo se califica.",
  datos: [{ dato: "Nota mínima: 7 sobre 10", pagina: 12 }, { dato: "Habilidad: Adaptabilidad", pagina: 3, asignaturas: ["Cálculo I", 5] }, { dato: "Sin página" }, { dato: " ", pagina: 1 }],
  tablas: [{ titulo: "Rúbrica oral", desde: 5, hasta: 6, columnas: ["Criterio", "Nivel 1"], filas: [["Claridad", "Bajo"]] }, { titulo: "Sin filas", desde: 1, hasta: 1 }],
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
  it("lists the documents of the career and the institutional ones, with their size and the summary of their card", async () => {
    const { db, queries } = dbAnswering(rows)
    const documents = (await supportDocumentsOn(db, "s-1"))!

    expect(documents.list).toEqual([
      { title: "Perfil de egreso", summary: "", bytes: 2000, fileId: "v-1" },
      { title: "Reglamento", summary: "Cómo se califica.", bytes: 5000, fileId: "v-2" },
    ])
    expect(queries[0].values).toEqual(["s-1"])
    expect(queries[0].sql).toContain("documento.carrera_id = asignatura.carrera_id or documento.carrera_id is null")
    expect(queries[0].sql).toContain("documento.indice_archivo_id = documento.archivo_id")
  })

  it("is null when the career has none", async () => {
    expect(await supportDocumentsOn(dbAnswering([]).db, "s-1")).toBeNull()
  })

  it("gives the card of a document by its number, leaving out malformed facts, tables and sections", async () => {
    const documents = (await supportDocumentsOn(dbAnswering(rows).db, "s-1"))!
    expect(documents.card(2)).toEqual({ facts: [{ text: "Nota mínima: 7 sobre 10", page: 12, subjects: [] }, { text: "Habilidad: Adaptabilidad", page: 3, subjects: ["Cálculo I"] }], tables: [{ title: "Rúbrica oral", from: 5, to: 6, columns: ["Criterio", "Nivel 1"], rows: [["Claridad", "Bajo"]] }], sections: [{ title: "Capítulo 1. Evaluación", from: 1, to: 4 }] })
    expect(documents.card(1)).toEqual({ facts: [], tables: [], sections: [] })
    expect(documents.card(3)).toEqual({ facts: [], tables: [], sections: [] })
  })

  it("opens the PDF of a document from the storage only when it is asked for", async () => {
    const opened: string[] = []
    const documents = (await supportDocumentsOn(dbAnswering(rows).db, "s-1", () => ({ get: async (disk, path) => (opened.push(`${disk}:${path}`), Buffer.from("%PDF")) })))!
    expect(opened).toEqual([])
    expect(await documents.file(2)).toEqual({ fileId: "v-2", pdf: Buffer.from("%PDF") })
    expect(opened).toEqual(["s3:b/r.pdf"])
  })
})
