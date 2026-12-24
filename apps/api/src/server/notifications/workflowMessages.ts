export const TEMPLATE_REDONE = "proceso.plantilla_rehecho"

export const SYLLABUS_CHANGED = "Su sílabo cambió"

export type TemplateChangedItem = { subject: string; returned: boolean; lost: boolean }

export function subjectNames(subjects: string[]): string {
  return subjects.length > 1 ? `${subjects.slice(0, -1).join(", ")} y ${subjects[subjects.length - 1]}` : (subjects[0] ?? "")
}

const namesOf = (items: TemplateChangedItem[]): string => subjectNames([...new Set(items.map((item) => item.subject))])

function singleChange({ subject, returned, lost }: TemplateChangedItem): string {
  const lostPart = "perdió las respuestas que el formulario nuevo ya no acepta"
  if (!returned) return `el sílabo de ${subject} ${lostPart}`
  return lost ? `el sílabo de ${subject} ${lostPart} y volvió a borrador; se conserva su historial` : `el sílabo de ${subject} volvió a borrador; se conserva su historial`
}

export function templateChangedNotice(items: TemplateChangedItem[]): [string, string] {
  const returned = items.filter((item) => item.returned)
  const lost = items.filter((item) => item.lost)
  const one = items.length === 1
  const closing = returned.length > 0 ? (one ? "Revíselo y vuelva a enviarlo." : "Revíselos y vuelva a enviarlos.") : one ? "Revíselo." : "Revíselos."
  if (one) return [SYLLABUS_CHANGED, `Cambió la plantilla: ${singleChange(items[0]!)}. ${closing}`]
  const parts = [
    lost.length > 0 ? `${lost.length === 1 ? `El sílabo de ${namesOf(lost)} perdió` : `Los sílabos de ${namesOf(lost)} perdieron`} las respuestas que el formulario nuevo ya no acepta.` : null,
    returned.length > 0 ? `${returned.length === 1 ? `El sílabo de ${namesOf(returned)} volvió` : `Los sílabos de ${namesOf(returned)} volvieron`} a borrador, con su historial.` : null,
  ]
  return ["Sus sílabos cambiaron", ["Cambió la plantilla.", ...parts.filter((part) => part !== null), closing].join(" ")]
}

export function returnedFromReviewNotice(subjects: string[]): [string, string] {
  if (subjects.length === 1) {
    return ["Sílabo devuelto a borrador", `El sílabo de ${subjects[0]}, pendiente de su revisión, volvió a borrador por un cambio de plantilla. Lo recibirá de nuevo cuando el docente lo envíe.`]
  }
  return [
    "Sílabos devueltos a borrador",
    `${subjects.length} sílabos pendientes de su revisión volvieron a borrador por un cambio de plantilla: ${subjectNames([...new Set(subjects)])}. Los recibirá de nuevo cuando los docentes los envíen.`,
  ]
}

export function workflowMessage(eventType: string, subject: string | null, _revision: number | null): [string, string] {
  if (subject === null) throw new Error("El aviso necesita un sílabo.")
  switch (eventType) {
    case "silabo.enviado":
      return ["Sílabo enviado", `Revise el sílabo de ${subject}.`]
    case "silabo.reenviado_coordinacion":
      return ["Sílabo corregido", `Revise de nuevo el sílabo de ${subject}.`]
    case "silabo.correccion_solicitada":
      return ["Corrección solicitada", `Corrija y reenvíe el sílabo de ${subject}.`]
    case "coordinacion.aprobado":
      return ["Sílabo aprobado por Coordinación", `Firme la bibliografía del sílabo de ${subject}.`]
    case "silabo.pendiente_firma":
      return ["Sílabo pendiente de firma", `Firme para finalizar el sílabo de ${subject}.`]
    case "silabo.aprobado":
      return ["Sílabo aprobado", `Ya puede descargar el PDF de ${subject}.`]
    case "silabo.eliminado":
      return [SYLLABUS_CHANGED, `Coordinación eliminó el sílabo de ${subject}. Complételo de nuevo.`]
    case "silabo.devuelto_borrador":
      return [SYLLABUS_CHANGED, `El sílabo de ${subject} volvió a borrador. Revíselo y envíelo de nuevo.`]
    case "documento.exportacion_fallida":
      return ["No se generó el PDF", `No se generó el PDF del sílabo de ${subject}. Revise el servicio de documentos.`]
    default:
      throw new Error("Tipo de notificación interna no soportado.")
  }
}
