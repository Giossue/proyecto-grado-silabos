import { describe, expect, it } from "vitest"
import { workflowMessage } from "./workflowMessages"

describe("workflow messages in the review order", () => {
  it("sends the teacher's syllabus to coordination first, then to the library, then back to the teacher to sign", () => {
    expect(workflowMessage("silabo.enviado", "Biología", 1)).toEqual(["Sílabo enviado", "Revise y apruebe el sílabo de Biología, revisión 1."])
    expect(workflowMessage("silabo.reenviado_coordinacion", "Biología", 2)).toEqual([
      "Sílabo corregido para revisar",
      "El docente corrigió el sílabo de Biología, revisión 2. Revíselo de nuevo.",
    ])
    expect(workflowMessage("coordinacion.aprobado", "Biología", 2)).toEqual(["Sílabo aprobado por Coordinación", "Revise y firme la bibliografía del sílabo de Biología, revisión 2."])
    expect(workflowMessage("silabo.pendiente_firma", "Biología", 2)).toEqual([
      "Sílabo pendiente de firma",
      "Coordinación aprobó y Biblioteca firmó la bibliografía del sílabo de Biología, revisión 2. Revíselo y firme para finalizar.",
    ])
  })

  it("keeps the correction notice for the teacher", () => {
    expect(workflowMessage("silabo.correccion_solicitada", "Biología", 2)).toEqual(["Corrección solicitada", "Revise las observaciones del sílabo de Biología, revisión 2, corríjalo y envíelo otra vez."])
  })
})
