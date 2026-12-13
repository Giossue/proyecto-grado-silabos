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
  return lost ? `el sílabo de ${subject} ${lostPart} y volvió a borrador; se conserva su historial` : `el sílabo de ${subject} volvió a borrador porque el formulario nuevo pide respuestas que faltan; se conserva su historial`
}

export function templateChangedNotice(items: TemplateChangedItem[]): [string, string] {
  const returned = items.filter((item) => item.returned)
  const lost = items.filter((item) => item.lost)
  const one = items.length === 1
  const closing = returned.length > 0 ? (one ? "Revíselo, envíelo y fírmelo de nuevo." : "Revíselos, envíelos y fírmelos de nuevo.") : one ? "Revíselo." : "Revíselos."
  if (one) return [SYLLABUS_CHANGED, `Cambió el formulario de la plantilla: ${singleChange(items[0]!)}. ${closing}`]
  const parts = [
    lost.length > 0 ? `${lost.length === 1 ? `El sílabo de ${namesOf(lost)} perdió` : `Los sílabos de ${namesOf(lost)} perdieron`} las respuestas que el formulario nuevo ya no acepta.` : null,
    returned.length > 0 ? `${returned.length === 1 ? `El sílabo de ${namesOf(returned)} volvió` : `Los sílabos de ${namesOf(returned)} volvieron`} a borrador, con su historial.` : null,
  ]
  return ["Sus sílabos cambiaron", ["Cambió el formulario de la plantilla.", ...parts.filter((part) => part !== null), closing].join(" ")]
}

export function returnedFromReviewNotice(subjects: string[]): [string, string] {
  if (subjects.length === 1) {
    return ["Un sílabo volvió a borrador", `El sílabo de ${subjects[0]}, que esperaba su revisión, volvió a borrador porque cambió el formulario de la plantilla. Le llegará de nuevo cuando el docente lo envíe.`]
  }
  return [
    "Sílabos devueltos a borrador",
    `${subjects.length} sílabos que esperaban su revisión volvieron a borrador porque cambió el formulario de la plantilla: ${subjectNames([...new Set(subjects)])}. Le llegarán de nuevo cuando los docentes los envíen.`,
  ]
}

export function workflowMessage(eventType: string, subject: string | null, revision: number | null): [string, string] {
  if (subject === null) throw new Error("El aviso necesita un sílabo.")
  const revisionLabel = revision === null ? "" : `, revisión ${revision}`
  switch (eventType) {
    case "silabo.enviado":
      return ["Sílabo enviado", `Revise y apruebe el sílabo de ${subject}${revisionLabel}.`]
    case "silabo.reenviado_coordinacion":
      return ["Sílabo corregido para revisar", `El docente corrigió el sílabo de ${subject}${revisionLabel}. Revíselo de nuevo.`]
    case "silabo.correccion_solicitada":
      return ["Corrección solicitada", `Revise las observaciones del sílabo de ${subject}${revisionLabel}, corríjalo y envíelo otra vez.`]
    case "coordinacion.aprobado":
      return ["Sílabo aprobado por Coordinación", `Revise y firme la bibliografía del sílabo de ${subject}${revisionLabel}.`]
    case "silabo.pendiente_firma":
      return ["Sílabo pendiente de firma", `Coordinación aprobó y Biblioteca firmó la bibliografía del sílabo de ${subject}${revisionLabel}. Revíselo y firme para finalizar.`]
    case "silabo.aprobado":
      return ["Sílabo aprobado", `Ya puede descargar el PDF firmado del sílabo de ${subject}${revisionLabel}.`]
    case "silabo.eliminado":
      return [SYLLABUS_CHANGED, `Coordinación eliminó el sílabo aprobado de ${subject}. Se borró lo que había escrito; complételo de nuevo.`]
    case "silabo.devuelto_borrador":
      return [
        SYLLABUS_CHANGED,
        `Cambiaron datos de la carrera, la malla o el proyecto de carrera que usa el sílabo de ${subject}. Se conservó lo que había escrito; revíselo, envíelo y fírmelo de nuevo.`,
      ]
    case "documento.exportacion_fallida":
      return [
        "No se pudieron generar los documentos",
        `Es el PDF del sílabo de ${subject}${revisionLabel}. Revise el servicio de documentos y la cola; después, Coordinación puede generarlo de nuevo desde «Documentos».`,
      ]
    default:
      throw new Error("Tipo de notificación interna no soportado.")
  }
}
