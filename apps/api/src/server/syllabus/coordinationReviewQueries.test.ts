// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import { historyOrder, reviewConditions, reviewOrder } from "./coordinationReviewQueries"

const render = (terms: Prisma.Sql[]): string => Prisma.join(terms, ", ").text

const PERIOD_END = Prisma.sql`(select pa.fecha_fin_periodo from convocatorias_carreras as cc
                inner join convocatorias_universidad as cu on cu.convocatoria_universidad_id = cc.convocatoria_universidad_id
                inner join periodos_academicos as pa on pa.periodo_academico_id = cu.periodo_academico_id
                where cc.convocatoria_carrera_id = silabos.convocatoria_carrera_id)`

describe("coordination list order", () => {
  it("keeps today's ORDER BY when no column is chosen", () => {
    expect(render(reviewOrder(null))).toBe(render([Prisma.sql`"silabos"."guardado_en" desc nulls last`]))
    expect(render(historyOrder(null))).toBe(
      render([
        Prisma.sql`${PERIOD_END} desc`,
        Prisma.sql`"silabos"."datos_academicos_silabo"->'subject'->>'name'`,
        Prisma.sql`"silabos"."datos_academicos_silabo"->'parallel'->>'code'`,
        Prisma.sql`"silabos"."silabo_id" asc`,
      ]),
    )
  })

  it("puts the chosen column first with nulls last and keeps the default keys as tie-breakers", () => {
    const review = render(reviewOrder({ column: "submitted", direction: "desc" }))
    expect(review).toMatch(/^\(select revisiones_silabo\.enviado_en from revisiones_silabo[\s\S]* desc nulls last, "silabos"\."guardado_en" desc nulls last, "silabos"\."silabo_id" asc$/)
    expect(render(reviewOrder({ column: "code", direction: "asc" }))).toMatch(/asignatura\.codigo_asignatura[\s\S]* asc nulls last, /)
    expect(render(reviewOrder({ column: "teacher", direction: "asc" }))).toMatch(/min\(usuario_docente\.nombre_usuario\)[\s\S]* asc nulls last, /)
  })

  it("sorts the whole history by the chosen column and leaves the latest period as the first tie-breaker", () => {
    const history = render(historyOrder({ column: "teacher", direction: "asc" }))
    expect(history).toMatch(/revisiones_silabo\.enviado_por[\s\S]* asc nulls last, \(select pa\.fecha_fin_periodo [\s\S]* desc, "silabos"\."datos_academicos_silabo"->'subject'->>'name', [\s\S]*"silabos"\."silabo_id" asc$/)
  })
})

describe("coordination review queue", () => {
  it("holds every syllabus whose latest revision coordination has not approved yet, before the library", () => {
    const where = reviewConditions({ careerId: null, search: "" }).text.replace(/\s+/g, " ")
    expect(where).toContain("silabos.estado_silabo = 'en_revision'")
    expect(where).toMatch(/not exists \(select 1 from aprobaciones_silabo where revisiones_silabo\.revision_silabo_id = aprobaciones_silabo\.revision_silabo_id\) and numero_revision = \(select max/)
    expect(where).not.toContain("envios_biblioteca")
  })

  it("leaves out the syllabi of a closed process, which nobody can decide any more", () => {
    const where = reviewConditions({ careerId: null, search: "" }).text.replace(/\s+/g, " ")
    expect(where).toContain("proceso_abierto.estado_convocatoria_universidad <> 'cerrado'")
  })

  it("searches by the name of the subject, not by its code", () => {
    const where = reviewConditions({ careerId: null, search: "redes" }).text
    expect(where).toContain("'subject'->>'name'")
    expect(where).not.toContain("'code'")
  })
})
