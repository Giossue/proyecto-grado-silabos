import { describe, expect, it } from "vitest"
import { returnedFromReviewNotice, templateChangedNotice, workflowMessage } from "./workflowMessages"

describe("workflow messages in the review order", () => {
  it("sends the teacher's syllabus to coordination first, then to the library, then back to the teacher to sign", () => {
    expect(workflowMessage("silabo.enviado", "Biología", 1)).toEqual(["Sílabo enviado", "Revise el sílabo de Biología."])
    expect(workflowMessage("silabo.reenviado_coordinacion", "Biología", 2)).toEqual([
      "Sílabo corregido",
      "Revise de nuevo el sílabo de Biología.",
    ])
    expect(workflowMessage("coordinacion.aprobado", "Biología", 2)).toEqual(["Sílabo aprobado por Coordinación", "Firme la bibliografía del sílabo de Biología."])
    expect(workflowMessage("silabo.pendiente_firma", "Biología", 2)).toEqual([
      "Sílabo pendiente de firma",
      "Firme para finalizar el sílabo de Biología.",
    ])
  })

  it("keeps the correction notice for the teacher", () => {
    expect(workflowMessage("silabo.correccion_solicitada", "Biología", 2)).toEqual(["Corrección solicitada", "Corrija y reenvíe el sílabo de Biología."])
  })
})

describe("avisos de un cambio del formulario", () => {
  it("dice al docente qué le pasó a su sílabo", () => {
    expect(templateChangedNotice([{ subject: "Redes", returned: true, lost: true }])).toEqual([
      "Su sílabo cambió",
      "Cambió la plantilla: el sílabo de Redes perdió las respuestas que el formulario nuevo ya no acepta y volvió a borrador; se conserva su historial. Revíselo y vuelva a enviarlo.",
    ])
    expect(templateChangedNotice([{ subject: "Redes", returned: true, lost: false }])[1]).toBe(
      "Cambió la plantilla: el sílabo de Redes volvió a borrador; se conserva su historial. Revíselo y vuelva a enviarlo.",
    )
    expect(templateChangedNotice([{ subject: "Redes", returned: false, lost: true }])[1]).toBe(
      "Cambió la plantilla: el sílabo de Redes perdió las respuestas que el formulario nuevo ya no acepta. Revíselo.",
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
      "Cambió la plantilla. Los sílabos de Redes y Bases perdieron las respuestas que el formulario nuevo ya no acepta. Los sílabos de Redes y Cálculo volvieron a borrador, con su historial. Revíselos y vuelva a enviarlos.",
    ])
    expect(templateChangedNotice([{ subject: "Redes", returned: false, lost: true }, { subject: "Redes", returned: false, lost: true }])[1]).toBe(
      "Cambió la plantilla. Los sílabos de Redes perdieron las respuestas que el formulario nuevo ya no acepta. Revíselos.",
    )
  })

  it("avisa a Coordinación o a Biblioteca de lo que dejó de esperar su revisión", () => {
    expect(returnedFromReviewNotice(["Redes"])).toEqual([
      "Sílabo devuelto a borrador",
      "El sílabo de Redes, pendiente de su revisión, volvió a borrador por un cambio de plantilla. Lo recibirá de nuevo cuando el docente lo envíe.",
    ])
    expect(returnedFromReviewNotice(["Redes", "Bases"])).toEqual([
      "Sílabos devueltos a borrador",
      "2 sílabos pendientes de su revisión volvieron a borrador por un cambio de plantilla: Redes y Bases. Los recibirá de nuevo cuando los docentes los envíen.",
    ])
  })
})
