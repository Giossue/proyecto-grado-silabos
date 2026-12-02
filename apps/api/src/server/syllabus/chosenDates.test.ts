// @vitest-environment node
import { describe, expect, it } from "vitest"
import { goldenTemplate } from "../configuration/testing"
import { calendarDate, chosenDate, deliveryDateSection, signedDocumentVariables, type SignedFacts } from "./snapshotDocuments"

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

describe("fechas del punto 12 elegidas en el calendario", () => {
  it("el documento imprime la fecha de entrega del docente y la de revisión del coordinador", () => {
    const variables = signedDocumentVariables({ delivery_date: "2026-11-18" }, facts("2026-11-24"))
    expect(variables.fecha_entrega).toBe("18-11-2026")
    expect(variables.fecha_revision).toBe("24-11-2026")
  })

  it("una revisión anterior, sin fechas elegidas, sigue con las fechas de envío y de aprobación", () => {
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

  it("el docente elige la fecha en la sección donde la plantilla imprime la fecha de entrega, no en otra con firmas", () => {
    const template = goldenTemplate()
    expect(template.sections.find((section) => section.id === deliveryDateSection(template))?.key).toBe("revision")
  })

  it("si la plantilla no imprime la fecha de entrega, no hay dónde elegirla", () => {
    const template = goldenTemplate()
    const variables = Object.fromEntries(Object.entries(template.definition.variables).filter(([, variable]) => variable.source !== "approval.submitted_on"))
    expect(deliveryDateSection({ ...template, definition: { ...template.definition, variables } })).toBeNull()
  })
})
