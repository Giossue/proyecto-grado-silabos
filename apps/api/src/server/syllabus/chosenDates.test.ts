// @vitest-environment node
import { describe, expect, it } from "vitest"
import { calendarDate, chosenDate, signedDocumentVariables, type SignedFacts } from "./snapshotDocuments"

// 2026-11-20 15:00 en Guayaquil (UTC-5).
const SENT = Date.parse("2026-11-20T20:00:00Z") / 1000
const REVIEWED = Date.parse("2026-11-25T20:00:00Z") / 1000

const facts = (reviewDate: string | null = null): SignedFacts => ({
  submittedAt: SENT,
  coordination: { reviewer: "María López", at: REVIEWED, reviewDate },
  approval: { approver: "María López", at: REVIEWED },
  verification: null,
  signatures: [],
})

describe("fechas de entrega y de revisión en el documento", () => {
  it("una revisión enviada con la fecha que eligió el docente, y la de revisión del coordinador, se imprimen igual", () => {
    const variables = signedDocumentVariables({ delivery_date: "2026-11-18" }, facts("2026-11-24"))
    expect(variables.fecha_entrega).toBe("18-11-2026")
    expect(variables.fecha_revision).toBe("24-11-2026")
  })

  it("sin fechas elegidas sigue con las fechas de envío y de aprobación", () => {
    const variables = signedDocumentVariables({}, facts())
    expect(variables.fecha_entrega).toBe("20-11-2026")
    expect(variables.fecha_revision).toBe("25-11-2026")
  })

  it("solo acepta días que existen en el calendario", () => {
    expect(calendarDate("2028-02-29")).toBe("2028-02-29")
    for (const value of ["2027-02-29", "2026-13-01", "20-11-2026", "", null, 20261120]) expect(calendarDate(value)).toBeNull()
    expect(chosenDate("2026-11-18")).toBe("18-11-2026")
    expect(chosenDate(undefined)).toBeNull()
  })
})
