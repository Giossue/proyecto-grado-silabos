export const TEMPLATE_REDONE = "proceso.plantilla_rehecho"

/** Un solo título por cada cosa que hay que hacer; el mensaje dice de qué sílabo y por qué. */
export const toElaborate = (count: number): string => (count === 1 ? "Sílabo por elaborar" : "Sílabos por elaborar")
export const toCorrect = (count: number): string => (count === 1 ? "Sílabo por corregir" : "Sílabos por corregir")
const TO_SIGN = "Sílabo por firmar"
const TO_REVIEW = "Sílabo por revisar"
const APPROVED = "Sílabo aprobado"
export const PROCESS_TITLE = "Proceso de sílabos"

export type CorrectionAuthor = "Coordinación" | "Biblioteca"

export type TemplateChangedItem = { subject: string; returned: boolean; lost: boolean }

export function subjectNames(subjects: string[]): string {
  const last = subjects[subjects.length - 1] ?? ""
  return subjects.length > 1 ? `${subjects.slice(0, -1).join(", ")} ${/^h?i(?!e)/i.test(last) ? "e" : "y"} ${last}` : last
}

const namesOf = (items: TemplateChangedItem[]): string => subjectNames([...new Set(items.map((item) => item.subject))])

const LOST = "respuestas que el formulario nuevo ya no acepta"

export function templateChangedNotice(items: TemplateChangedItem[]): [string, string] {
  if (items.length === 1) {
    const { subject, returned, lost } = items[0]!
    const what = returned ? `Volvió a borrador porque cambió la plantilla; ${lost ? `perdió ${LOST}` : "se conservó su contenido"}` : `Cambió la plantilla y perdió ${LOST}`
    return [toCorrect(1), `${subject}. ${what}.`]
  }
  const lost = items.filter((item) => item.lost)
  const returned = items.filter((item) => item.returned)
  const parts = [
    ...(returned.length > 0 ? [`${returned.length === 1 ? "Volvió" : "Volvieron"} a borrador: ${namesOf(returned)}.`] : []),
    ...(lost.length > 0 ? [`${lost.length === 1 ? "Perdió" : "Perdieron"} ${LOST}: ${namesOf(lost)}.`] : []),
  ]
  return [toCorrect(items.length), ["Cambió la plantilla.", ...parts].join(" ")]
}

export function backToDraftNotice(subjects: string[], count = subjects.length): [string, string] {
  return [toCorrect(count), `${subjectNames(subjects)}. ${count === 1 ? "Volvió" : "Volvieron"} a borrador porque cambiaron datos de la malla; se conservó su contenido.`]
}

export function restartedNotice(subjects: string[], count: number, reason: string): [string, string] {
  return [toElaborate(count), `${subjectNames(subjects)}. ${count === 1 ? "Empieza" : "Empiezan"} de nuevo porque ${reason}; se eliminó el contenido anterior.`]
}

export function removedNotice(subjects: string[], count: number, reason: string): [string, string] {
  return [PROCESS_TITLE, `Se ${count === 1 ? "eliminó el sílabo" : "eliminaron los sílabos"} de ${subjectNames(subjects)} porque ${reason}.`]
}

export function releasedNotice(subject: string, parallel: string, replaced: boolean): [string, string] {
  return [PROCESS_TITLE, `${subject}, paralelo ${parallel}. ${replaced ? "El paralelo pasó a otro docente; se eliminó su sílabo." : "El paralelo ya no está a su cargo."}`]
}

export function assignedNotice(subject: string, parallel: string, dueOn: string): [string, string] {
  return [toElaborate(1), `${subject}, paralelo ${parallel}. La entrega vence el ${dueOn}.`]
}

export function assignedManyNotice(count: number, dueOn: string): [string, string] {
  return [toElaborate(count), `Se le asignaron ${count} sílabos. La entrega vence el ${dueOn}.`]
}

export function openedNotice(count: number, dueOn: string): [string, string] {
  return [toElaborate(count), `Tiene ${count === 1 ? "un sílabo" : `${count} sílabos`} por elaborar. La entrega vence el ${dueOn}.`]
}

export function workflowMessage(eventType: string, subject: string | null, correctionAuthor: CorrectionAuthor = "Coordinación"): [string, string] {
  if (subject === null) throw new Error("El aviso necesita un sílabo.")
  switch (eventType) {
    case "silabo.enviado":
      return [TO_REVIEW, `${subject}. El docente lo envió.`]
    case "silabo.reenviado_coordinacion":
      return [TO_REVIEW, `${subject}. El docente lo corrigió.`]
    case "coordinacion.aprobado":
      return [TO_REVIEW, `${subject}. Coordinación lo aprobó; falta revisar la bibliografía.`]
    case "silabo.correccion_solicitada":
      return [toCorrect(1), `${subject}. ${correctionAuthor} solicitó una corrección.`]
    case "silabo.devuelto_borrador":
      return backToDraftNotice([subject])
    case "silabo.pendiente_firma":
      return [TO_SIGN, `${subject}. Coordinación y Biblioteca ya lo aprobaron; falta su firma.`]
    case "silabo.aprobado":
      return [APPROVED, `${subject}. Ya puede descargar el PDF.`]
    case "silabo.eliminado":
      return restartedNotice([subject], 1, "Coordinación lo reinició")
    case "documento.exportacion_fallida":
      return ["PDF no generado", `${subject}. Revise el servicio de documentos.`]
    default:
      throw new Error("Tipo de notificación interna no soportado.")
  }
}
