import type { ReviewTimelineEvent, SyllabusEvent } from "@/api/reviews"

export const eventText = (event: SyllabusEvent & Partial<Pick<ReviewTimelineEvent, "by">>): string =>
  ({
    enviado: event.revision_number > 1 ? "El docente volvió a enviar el sílabo" : "El docente envió el sílabo",
    biblioteca_verifico: "Biblioteca firmó la bibliografía",
    coordinacion_aprobo: "Coordinación aprobó y envió a Biblioteca",
    correccion: "Coordinación solicitó correcciones",
    devuelto_biblioteca: "Biblioteca solicitó correcciones",
    aprobado: event.by === null ? "Sílabo aprobado" : "Coordinación aprobó el sílabo",
    docente_firmo: "El docente firmó y finalizó",
  })[event.kind]
