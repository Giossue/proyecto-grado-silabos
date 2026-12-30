// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { Db } from "../../prisma/db"
import { supportDocumentsOn } from "./teacherDocuments"

const outline = {
  trata: "Cómo se califica.",
  datos: [{ dato: "Nota mínima: 7 sobre 10", pagina: 12 }, { dato: "Habilidad: Adaptabilidad", pagina: 3, asignaturas: ["Cálculo I", 5] }, { dato: "Sin página" }, { dato: " ", pagina: 1 }],
  tablas: [{ titulo: "Rúbrica oral", desde: 5, hasta: 6, columnas: ["Criterio", "Nivel 1"], filas: [["Claridad", "Bajo"]] }, { titulo: "Sin filas", desde: 1, hasta: 1 }],
  secciones: [{ titulo: "Capítulo 1. Evaluación", desde: 1, hasta: 4, trata: "Los parciales.", resumen: "- Cada parcial vale 50 %." }, { titulo: "Anexo", desde: 5, hasta: 5 }, { titulo: "Sin páginas", resumen: "Falta." }],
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
  it("lists the documents of the career and the institutional ones, with their size and what they are about", async () => {
    const { db, queries } = dbAnswering(rows)
    const documents = (await supportDocumentsOn(db, "s-1"))!

    expect(documents.list).toEqual([
      { title: "Perfil de egreso", topic: "", bytes: 2000, fileId: "v-1" },
      { title: "Reglamento", topic: "Cómo se califica.", bytes: 5000, fileId: "v-2" },
    ])
    expect(queries[0].values).toEqual(["s-1"])
    expect(queries[0].sql).toContain("documento.carrera_id = asignatura.carrera_id or documento.carrera_id is null")
    expect(queries[0].sql).toContain("documento.indice_archivo_id = documento.archivo_id")
  })

  it("is null when the career has none", async () => {
    expect(await supportDocumentsOn(dbAnswering([]).db, "s-1")).toBeNull()
  })

  it("gives the index of a document by its number, leaving out malformed facts, tables and sections", async () => {
    const documents = (await supportDocumentsOn(dbAnswering(rows).db, "s-1"))!
    expect(documents.index(2)).toEqual({ facts: [{ text: "Nota mínima: 7 sobre 10", page: 12, subjects: [] }, { text: "Habilidad: Adaptabilidad", page: 3, subjects: ["Cálculo I"] }], tables: [{ title: "Rúbrica oral", from: 5, to: 6, columns: ["Criterio", "Nivel 1"], rows: [["Claridad", "Bajo"]] }], sections: [{ title: "Capítulo 1. Evaluación", from: 1, to: 4, topic: "Los parciales.", summary: "- Cada parcial vale 50 %." }, { title: "Anexo", from: 5, to: 5, topic: "", summary: "" }] })
    expect(documents.index(1)).toEqual({ facts: [], tables: [], sections: [] })
    expect(documents.index(3)).toEqual({ facts: [], tables: [], sections: [] })
  })

  it("keeps only what it is about from the card of the earlier format, so the PDF is read until it is built again", async () => {
    const earlier = { resumen: "Cómo se califica.", datos: [{ dato: "Nota mínima: 7", pagina: 1 }], tablas: [], secciones: [{ titulo: "Uno", desde: 1, hasta: 2, resumen: "Notas." }] }
    const documents = (await supportDocumentsOn(dbAnswering([{ ...rows[1], outline: JSON.stringify(earlier) }]).db, "s-1"))!
    expect(documents.list[0].topic).toBe("Cómo se califica.")
    expect(documents.index(1)).toEqual({ facts: [], tables: [], sections: [] })
  })

  it("opens the PDF of a document from the storage only when it is asked for", async () => {
    const opened: string[] = []
    const documents = (await supportDocumentsOn(dbAnswering(rows).db, "s-1", () => ({ get: async (disk, path) => (opened.push(`${disk}:${path}`), Buffer.from("%PDF")) })))!
    expect(opened).toEqual([])
    expect(await documents.file(2)).toEqual({ fileId: "v-2", pdf: Buffer.from("%PDF") })
    expect(opened).toEqual(["s3:b/r.pdf"])
  })
})
