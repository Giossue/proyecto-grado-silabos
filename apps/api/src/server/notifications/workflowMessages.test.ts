import { describe, expect, it } from "vitest"
import { returnedFromReviewNotice, templateChangedNotice, workflowMessage } from "./workflowMessages"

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

describe("avisos de un cambio del formulario", () => {
  it("dice al docente qué le pasó a su sílabo", () => {
    expect(templateChangedNotice([{ subject: "Redes", returned: true, lost: true }])).toEqual([
      "Su sílabo cambió",
      "Cambió el formulario de la plantilla: el sílabo de Redes perdió las respuestas que el formulario nuevo ya no acepta y volvió a borrador; se conserva su historial. Revíselo, envíelo y fírmelo de nuevo.",
    ])
    expect(templateChangedNotice([{ subject: "Redes", returned: true, lost: false }])[1]).toBe(
      "Cambió el formulario de la plantilla: el sílabo de Redes volvió a borrador porque el formulario nuevo pide respuestas que faltan; se conserva su historial. Revíselo, envíelo y fírmelo de nuevo.",
    )
    expect(templateChangedNotice([{ subject: "Redes", returned: false, lost: true }])[1]).toBe(
      "Cambió el formulario de la plantilla: el sílabo de Redes perdió las respuestas que el formulario nuevo ya no acepta. Revíselo.",
    )
  })

  it("junta en un aviso los sílabos del mismo docente", () => {
    expect(
      templateChangedNotice([
        { subject: "Redes", returned: true, lost: true },
        { subject: "Bases", returned: false, lost: true },
        { subject: "Cálculo", returned: true, lost: false },
      ]),
    ).toEqual([
      "Sus sílabos cambiaron",
      "Cambió el formulario de la plantilla. Los sílabos de Redes y Bases perdieron las respuestas que el formulario nuevo ya no acepta. Los sílabos de Redes y Cálculo volvieron a borrador, con su historial. Revíselos, envíelos y fírmelos de nuevo.",
    ])
    expect(templateChangedNotice([{ subject: "Redes", returned: false, lost: true }, { subject: "Redes", returned: false, lost: true }])[1]).toBe(
      "Cambió el formulario de la plantilla. Los sílabos de Redes perdieron las respuestas que el formulario nuevo ya no acepta. Revíselos.",
    )
  })

  it("avisa a Coordinación o a Biblioteca de lo que dejó de esperar su revisión", () => {
    expect(returnedFromReviewNotice(["Redes"])).toEqual([
      "Un sílabo volvió a borrador",
      "El sílabo de Redes, que esperaba su revisión, volvió a borrador porque cambió el formulario de la plantilla. Le llegará de nuevo cuando el docente lo envíe.",
    ])
    expect(returnedFromReviewNotice(["Redes", "Bases"])).toEqual([
      "Sílabos devueltos a borrador",
      "2 sílabos que esperaban su revisión volvieron a borrador porque cambió el formulario de la plantilla: Redes y Bases. Le llegarán de nuevo cuando los docentes los envíen.",
    ])
  })
})
