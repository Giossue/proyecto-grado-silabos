// @vitest-environment node
import { describe, expect, it } from "vitest"
import { fakeDb } from "../shared/testing"
import type { ReviewFilters } from "./reviews"
import { createLibraryReviewRepository, LIBRARY_PENDING_SQL, libraryOrder, libraryReviewCounts, OUTCOME_SQL, STATE_SQL } from "./reviewQueries"

describe("library list order", () => {
  it("keeps today's ORDER BY when no column is chosen", () => {
    const order = libraryOrder(null)
    expect(order.text).toBe("revision.enviado_en desc")
    expect(order.values).toEqual([])
  })

  it("puts the chosen column first with nulls last and keeps the send date and id as tie-breakers", () => {
    expect(libraryOrder({ column: "signed", direction: "desc" }).text).toBe(
      "(select usuario_orden.nombre_usuario from usuarios as usuario_orden where usuario_orden.usuario_id = envios_biblioteca.verificado_por) desc nulls last, " +
        "revision.enviado_en desc, envios_biblioteca.envio_biblioteca_id asc",
    )
  })

  it("sorts the state by the label shown in the table", () => {
    const { text, values } = libraryOrder({ column: "state", direction: "asc" })
    expect(values).toEqual(["pendiente", "Pendiente", "atendido", "Revisado", "firmado", "Aprobado"])
    expect(text).not.toContain("silabo.estado_silabo when")
    expect(text).toMatch(/ asc nulls last, revision\.enviado_en desc, envios_biblioteca\.envio_biblioteca_id asc$/)
  })
})

const compact = (text: string) => text.replace(/\s+/g, " ")
const REACHED = /exists \(select 1 from aprobaciones_silabo as aprobacion_envio where aprobacion_envio\.revision_silabo_id = revision\.revision_silabo_id\) or envios_biblioteca\.verificado_en is not null or revision\.correccion_etapa = 'biblioteca'/

describe("library list in the review order", () => {
  it("lists a delivery only once coordination approved it or the library already acted on it", async () => {
    const { db, queries } = fakeDb((query) => (query.text.includes("count(*)::int as total") ? [{ total: 0 }] : []))
    await createLibraryReviewRepository(db).page({ state: null, search: null, facultyId: null, period: "actual", periodId: null, handledBy: null }, 1, 20)
    const where = compact(queries[1].text)
    expect(where).toMatch(REACHED)
    expect(where).toMatch(/exists \(select 1 from aprobaciones_silabo as aprobacion_posterior where aprobacion_posterior\.revision_silabo_id = posterior\.revision_silabo_id\) or envio_posterior\.verificado_en is not null or posterior\.correccion_etapa = 'biblioteca'/)
  })

  it("tells for each row where its syllabus is while it stays under review", async () => {
    const base = { revisionId: "r1", syllabusId: "s1", revisionNumber: 1, sentBy: "u1", signedBy: null, sentAt: "x", state: "pendiente", outcome: "pendiente", responsibleId: null }
    const { db } = fakeDb((query) => {
      if (query.text.includes("count(*)::int as total")) return [{ total: 3 }]
      if (query.text.includes("as \"latestApproved\"")) {
        return [
          { ...base, syllabusState: "en_revision", latestApproved: true, latestVerified: false },
          { ...base, revisionId: "r2", syllabusState: "en_revision", outcome: "devuelto", latestApproved: false, latestVerified: false },
          { ...base, revisionId: "r3", syllabusState: "aprobado", outcome: "firmado", latestApproved: true, latestVerified: true },
        ]
      }
      return []
    })
    const { items } = await createLibraryReviewRepository(db).page({ state: null, search: null, facultyId: null, period: "actual", periodId: null, handledBy: null }, 1, 20)
    expect(items.map((item) => item.reviewStage)).toEqual(["biblioteca", "coordinacion", null])
  })

})

const NO_FILTERS: ReviewFilters = { state: null, search: null, facultyId: null, period: "actual", periodId: null, handledBy: null }
const pageQueries = async (filters: Partial<ReviewFilters> = {}) => {
  const { db, queries } = fakeDb((query) => (query.text.includes("count(*)::int as total") ? [{ total: 1 }] : []))
  await createLibraryReviewRepository(db).page({ ...NO_FILTERS, ...filters }, 1, 20)
  return { count: queries[1], rows: queries[2] }
}
const PENDING_STATE = new RegExp(
  `^CASE WHEN ${compact(LIBRARY_PENDING_SQL.text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} and silabo\\.estado_silabo = 'en_revision' THEN 'pendiente' WHEN envios_biblioteca\\.verificado_en IS NOT NULL OR silabo\\.estado_silabo = 'aprobado' THEN 'firmado' ELSE 'atendido' END$`,
)

describe("library state shown to the librarian: «Pendiente» only while it can sign", () => {
  it("a delivery the library signed is «Aprobado», even if its syllabus went back to draft", () => {
    expect(compact(STATE_SQL.text)).toMatch(PENDING_STATE)
    expect(compact(OUTCOME_SQL.text)).toMatch(/^CASE WHEN envios_biblioteca\.verificado_en IS NOT NULL THEN 'firmado'/)
  })

  it("a delivery coordination approved and the library has not signed or returned is «Pendiente»", () => {
    expect(compact(LIBRARY_PENDING_SQL.text)).toMatch(/\) = 'pendiente' and \(exists \(select 1 from aprobaciones_silabo as aprobacion_envio/)
    expect(compact(OUTCOME_SQL.text)).toMatch(/ELSE 'pendiente' END$/)
    expect(compact(STATE_SQL.text)).toContain("and silabo.estado_silabo = 'en_revision' THEN 'pendiente'")
  })

  it("a delivery the library signed that waits for the teacher's final signature is «Aprobado»", () => {
    expect(compact(STATE_SQL.text)).toMatch(PENDING_STATE)
    expect(compact(STATE_SQL.text)).toContain("WHEN envios_biblioteca.verificado_en IS NOT NULL OR")
  })

  it("a fully approved syllabus is «Aprobado»", () => {
    expect(compact(STATE_SQL.text)).toContain("OR silabo.estado_silabo = 'aprobado' THEN 'firmado'")
  })

  it("a delivery the library returned to the teacher is «Revisado»", () => {
    expect(compact(OUTCOME_SQL.text)).toMatch(/THEN 'firmado' WHEN revision\.correccion_etapa = 'biblioteca' THEN 'devuelto'/)
    expect(compact(STATE_SQL.text)).toMatch(/ELSE 'atendido' END$/)
  })

  it("shows each syllabus once, by its latest delivery that reached the library", async () => {
    const { rows } = await pageQueries()
    expect(compact(rows.text)).toMatch(
      /not exists \(select 1 from revisiones_silabo as posterior inner join envios_biblioteca as envio_posterior on envio_posterior\.revision_silabo_id = posterior\.revision_silabo_id where envio_posterior\.verificacion_heredada = false and posterior\.silabo_id = revision\.silabo_id and posterior\.numero_revision > revision\.numero_revision and \(exists/,
    )
    expect(compact(rows.text)).toContain("envios_biblioteca.verificacion_heredada = false")
  })

  it("lists only what the library can review now or already signed: a returned or replaced delivery stays out", async () => {
    const { count, rows } = await pageQueries()
    for (const query of [count, rows]) expect(compact(query.text)).toMatch(/= 'pendiente' or envios_biblioteca\.verificado_en is not null\)/)
  })

  it("filters «Pendiente», «Revisado» and «Aprobado» by the shown state, the same way in the count and the rows", async () => {
    for (const state of ["pendiente", "atendido", "firmado"]) {
      const { count, rows } = await pageQueries({ state })
      expect(compact(count.text)).toContain("THEN 'firmado' ELSE 'atendido' END) = ")
      expect(count.values).toContain(state)
      expect(compact(rows.text)).toContain("THEN 'firmado' ELSE 'atendido' END) = ")
      expect(rows.values).toContain(state)
    }
  })

  it("an old link with a former state shows what the library already reviewed", async () => {
    for (const state of ["devuelto", "reemplazado"]) {
      const { count } = await pageQueries({ state })
      expect(count.values).toContain("atendido")
      expect(count.values).not.toContain(state)
    }
  })

  it("counts «Pendiente», «Revisado» and «Aprobado» with the shown state, for the current process", async () => {
    const { db, queries } = fakeDb((query) =>
      query.text.includes("group by estado")
        ? [
            { state: "pendiente", total: 2 },
            { state: "atendido", total: 5 },
            { state: "firmado", total: 1 },
          ]
        : [],
    )
    expect(await libraryReviewCounts(db)).toEqual({ pendiente: 2, atendido: 5, firmado: 1 })
    const text = compact(queries.at(-1)!.text)
    expect(text).toMatch(REACHED)
    expect(text).toContain("THEN 'firmado' ELSE 'atendido' END as estado")
  })

  it("adds a short note to each «Revisado» row, from the data of its delivery", async () => {
    const base = { revisionId: "r", syllabusId: "s", revisionNumber: 1, sentBy: "u1", signedBy: null, sentAt: "x", outcome: "firmado", responsibleId: null, latestApproved: true, latestVerified: true }
    const { db, queries } = fakeDb((query) => {
      if (query.text.includes("count(*)::int as total")) return [{ total: 4 }]
      if (query.text.includes('as "latestApproved"')) {
        return [
          { ...base, state: "atendido", syllabusState: "en_revision", verified: true, newer: false },
          { ...base, state: "atendido", syllabusState: "correccion_solicitada", verified: false, newer: false },
          { ...base, state: "atendido", syllabusState: "en_revision", verified: false, newer: true },
          { ...base, state: "pendiente", syllabusState: "en_revision", verified: false, newer: false },
        ]
      }
      return []
    })
    const { items } = await createLibraryReviewRepository(db).page(NO_FILTERS, 1, 20)
    expect(items.map((item) => item.libraryNote)).toEqual(["Falta la firma del docente", "Devuelto al docente", "Devuelto al docente", null])
    const text = compact(queries[2].text)
    expect(text).toContain("envios_biblioteca.verificado_en is not null as verified")
    expect(text).toContain("exists (select 1 from revisiones_silabo as mas_nueva where mas_nueva.silabo_id = revision.silabo_id and mas_nueva.numero_revision > revision.numero_revision) as newer")
  })

  it("leaves out of the list and of the counts a syllabus back in draft or not started", async () => {
    const { count, rows } = await pageQueries()
    for (const query of [count, rows]) {
      expect(compact(query.text)).toContain("silabo.estado_silabo not in (")
      expect(query.values).toEqual(expect.arrayContaining(["borrador", "sin_iniciar"]))
    }
    const { db, queries } = fakeDb(() => [])
    await libraryReviewCounts(db)
    expect(compact(queries.at(-1)!.text)).toContain("silabo.estado_silabo not in (")
    expect(queries.at(-1)!.values).toEqual(expect.arrayContaining(["borrador", "sin_iniciar"]))
  })

  it("keeps the history of past processes as it was, drafts included", async () => {
    const { count } = await pageQueries({ period: "terminado" })
    expect(compact(count.text)).not.toContain("silabo.estado_silabo not in (")
  })

  it("keeps the search, faculty and period filters", async () => {
    const { count } = await pageQueries({ search: "Álgebra", facultyId: "f1", periodId: "p1" })
    const text = compact(count.text)
    expect(text).toContain("carrera.facultad_id = ")
    expect(text).toContain("periodo.periodo_academico_id = ")
    expect(text).toContain("usuario_busqueda.nombre_usuario")
    expect(count.values).toEqual(expect.arrayContaining(["f1", "p1"]))
  })

  it("pages the rows twenty at a time", async () => {
    const { db, queries } = fakeDb((query) => (query.text.includes("count(*)::int as total") ? [{ total: 45 }] : []))
    await createLibraryReviewRepository(db).page(NO_FILTERS, 3, 20)
    expect(queries[2].values.slice(-2)).toEqual([20, 40])
  })
})

describe("library pending notifications", () => {
  it("keep meaning a delivery waiting for the library's signature", () => {
    expect(compact(LIBRARY_PENDING_SQL.text)).toMatch(/^\(CASE WHEN envios_biblioteca\.verificado_en IS NOT NULL THEN 'firmado' .* END\) = 'pendiente' and \(exists/)
    expect(compact(LIBRARY_PENDING_SQL.text)).not.toContain("estado_silabo = 'en_revision'")
  })
})
