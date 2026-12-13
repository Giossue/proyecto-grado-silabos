// @vitest-environment node
import { describe, expect, it } from "vitest"
import { fakeDb } from "../shared/testing"
import { createLibraryReviewRepository, libraryOrder, libraryReviewCounts } from "./reviewQueries"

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
    expect(values).toEqual(["Anterior", "sin_iniciar", "Sin iniciar", "borrador", "Borrador", "en_revision", "En revisión", "correccion_solicitada", "Corrección solicitada", "aprobado", "Aprobado"])
    expect(text).toContain("silabo.estado_silabo")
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

  it("a delivery whose syllabus went back to draft is no longer pending: it counts as the previous one", async () => {
    const { db, queries } = fakeDb((query) => (query.text.includes("count(*)::int as total") ? [{ total: 0 }] : []))
    await createLibraryReviewRepository(db).page({ state: "pendiente", search: null, facultyId: null, period: "actual", periodId: null, handledBy: null }, 1, 20)
    expect(compact(queries[1].text)).toMatch(/WHEN EXISTS \( SELECT 1 FROM silabos vuelto WHERE vuelto\.silabo_id = revision\.silabo_id AND vuelto\.estado_silabo = 'borrador' \) THEN 'reemplazado'/)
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

  it("counts what is waiting in the library apart from what waits for coordination or the teacher", async () => {
    const { db, queries } = fakeDb((query) =>
      query.text.includes("group by estado")
        ? [
            { state: "en_revision", outcome: "pendiente", total: 2 },
            { state: "en_revision", outcome: "firmado", total: 1 },
            { state: "en_revision", outcome: "devuelto", total: 1 },
            { state: "aprobado", outcome: "firmado", total: 4 },
            { state: "correccion_solicitada", outcome: "devuelto", total: 3 },
          ]
        : [],
    )
    expect(await libraryReviewCounts(db)).toEqual({ pendiente: 4, biblioteca: 2, firmado: 4, devuelto: 3 })
    expect(compact(queries.at(-1)!.text)).toMatch(REACHED)
  })
})
