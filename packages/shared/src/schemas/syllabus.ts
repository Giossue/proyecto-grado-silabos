import { z } from "zod"
import { field, is, nullableField, prohibitedField, requiredField, sometimesField } from "./fields"
import { COORDINATION_HISTORY_SORTS, COORDINATION_REVIEW_SORTS, sortFields } from "./listSort"

type Exists = (value: unknown) => Promise<boolean>

export const SEARCH_MAX = 120

export function listingFiltersSchema(states: readonly string[]) {
  return z.object({
    q: nullableField("búsqueda", [is.string(), is.max(SEARCH_MAX)]),
    state: nullableField("estado", [is.oneOf(["all", ...states])]),
    page: nullableField("página", [is.integer(), is.min(1)]),
  })
}

export const reviewSearchSchema = z.object({ search: nullableField("búsqueda", [is.string(), is.max(SEARCH_MAX)]), ...sortFields(COORDINATION_REVIEW_SORTS) })

export function reviewHistorySchema(periodExists?: Exists) {
  return z.object({
    q: nullableField("búsqueda", [is.string(), is.max(SEARCH_MAX)]),
    period: nullableField("período", [is.uuid(), ...(periodExists ? [is.existing(periodExists)] : [])]),
    ...sortFields(COORDINATION_HISTORY_SORTS),
  })
}

export const JUSTIFICATION_MIN = 10
export const JUSTIFICATION_MAX = 10000

export const changeRequestSchema = z.object({
  justification: requiredField("comentario", [is.string(), is.min(JUSTIFICATION_MIN), is.max(JUSTIFICATION_MAX)]),
  correction_destination: sometimesField("destino de la corrección", [is.oneOf(["biblioteca", "coordinacion"])]),
})

export function convocationSchema(openProcessExists?: Exists) {
  return z.object({ process_id: requiredField("proceso", [is.uuid(), ...(openProcessExists ? [is.existing(openProcessExists)] : [])]) })
}

const lockVersion = () => requiredField("versión de edición", [is.integer(), is.min(0)])

export const lockVersionSchema = z.object({ version_bloqueo: lockVersion() })

/** Fecha de entrega del punto 12 (AAAA-MM-DD), elegida por el docente. */
export const deliveryDateSchema = lockVersionSchema.extend({ fecha_entrega: z.string().describe("AAAA-MM-DD") })

export const draftFieldSchema = z.object({
  version_bloqueo: lockVersion(),
  value: field("valor", [is.array()], { present: true, nullable: true }),
})

export const TEACHER_ASSISTANT_MESSAGE_MAX = 4000

export function teacherAssistantRequestSchema(messageCharacters: number = TEACHER_ASSISTANT_MESSAGE_MAX) {
  return z.object({
    message: requiredField<string>("pedido", [is.string(), is.max(messageCharacters)]),
    idempotency_key: requiredField<string>("clave del pedido", [is.uuid()]),
  })
}

export const submissionSchema = z.object({
  version_bloqueo: lockVersion(),
  idempotency_key: requiredField("identificador de la solicitud", [is.uuid()]),
  signature: nullableField("firma electrónica", [is.array()]),
})

export const idempotencySchema = z.object({ idempotency_key: requiredField("identificador de la solicitud", [is.uuid()]) })

export const redoConfirmationSchema = z.object({ confirmar_rehacer: sometimesField("confirmación para rehacer los sílabos", [is.boolean()]) })

export const deadlineExtensionSchema = z.object({
  stage: prohibitedField("etapa", "La prórroga solo modifica la fecha límite de entrega."),
  due_at: requiredField("fecha límite", [is.date()]),
  confirmar_rehacer: sometimesField("confirmación para rehacer los sílabos", [is.boolean()]),
  confirmar_cambios: sometimesField("confirmación para aplicar los cambios pendientes", [is.boolean()]),
})

export function processCreationSchema(periodExists?: Exists) {
  return z.object({
    period_id: requiredField("proceso de sílabos", [is.uuid(), ...(periodExists ? [is.existing(periodExists)] : [])]),
    starts_at: requiredField("fecha de inicio", [is.date()]),
    due_at: requiredField("fecha límite", [is.date()]),
  })
}
