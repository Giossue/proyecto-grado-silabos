import { z } from "zod"
import { addFailures, checkItems, field, fieldFailures, is, itemsAt, nullableField, prohibitedField, requiredField, sometimesField } from "./fields"
import { isBlank } from "./rules"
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

export const reviewSearchSchema = z.object({ search: nullableField("búsqueda", [is.string(), is.max(SEARCH_MAX)]), malla: nullableField("malla", [is.uuid()]), ...sortFields(COORDINATION_REVIEW_SORTS) })

export function reviewHistorySchema(periodExists?: Exists) {
  return z.object({
    q: nullableField("búsqueda", [is.string(), is.max(SEARCH_MAX)]),
    period: nullableField("periodo", [is.uuid(), ...(periodExists ? [is.existing(periodExists)] : [])]),
    ...sortFields(COORDINATION_HISTORY_SORTS),
  })
}

export const JUSTIFICATION_MIN = 10
export const JUSTIFICATION_MAX = 10000

export const CORRECTION_COMMENTS_MAX = 50
export const CORRECTION_COMMENT_MAX = 2000
export const CORRECTION_QUOTE_MAX = 1000
export const NOTE_OR_COMMENT = "Escriba la nota para el docente."

export type CorrectionCommentInput = { section_key: string; field_key: string; part?: string | null; quote?: string | null; text: string }

const commentEntries = (value: unknown): unknown[] => (typeof value === "object" && value !== null ? Object.values(value) : [])

export const changeRequestSchema = z
  .object({
    justification: field<string | null>("nota para el docente"),
    comments: field<CorrectionCommentInput[]>("comentarios", [is.array(), is.max(CORRECTION_COMMENTS_MAX)]),
  })
  .superRefine(async (input, context) => {
    const note = isBlank(input.justification) ? null : input.justification
    const comments = commentEntries(input.comments)
    if (note === null && comments.length === 0) addFailures(context, ["justification"], [NOTE_OR_COMMENT])
    if (note !== null) addFailures(context, ["justification"], await fieldFailures(note, "nota para el docente", [is.string(), is.min(JUSTIFICATION_MIN), is.max(JUSTIFICATION_MAX)]))
    for (const [position, entry] of comments.entries()) {
      const item = typeof entry === "object" && entry !== null ? (entry as Record<string, unknown>) : {}
      const check = async (key: string, label: string, checks: Parameters<typeof fieldFailures>[2], required: boolean) =>
        addFailures(context, ["comments", position, key], await fieldFailures(item[key], label, checks, { required, nullable: !required }))
      await check("section_key", "sección", [is.string(), is.max(120)], true)
      await check("field_key", "campo", [is.string(), is.max(120)], true)
      await check("part", "parte", [is.string(), is.max(200)], false)
      await check("quote", "cita", [is.string(), is.max(CORRECTION_QUOTE_MAX)], false)
      await check("text", "comentario", [is.string(), is.max(CORRECTION_COMMENT_MAX)], true)
    }
  })

export const correctionCommentFormSchema = z.object({ text: requiredField<string>("comentario", [is.string(), is.max(CORRECTION_COMMENT_MAX)]) })

const lockVersion = () => requiredField("versión de edición", [is.integer(), is.min(0)])

export const lockVersionSchema = z.object({ version_bloqueo: lockVersion() })

/** Sin pregunta se recupera la versión entera. */
export const restoreVersionSchema = lockVersionSchema.extend({ pregunta: nullableField("pregunta", [is.string(), is.max(120)]) })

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
  /** Solo en la firma final del docente: el día de entrega que elige al firmar (AAAA-MM-DD). */
  fecha_entrega: z.string().nullish().describe("AAAA-MM-DD"),
})

export const idempotencySchema = z.object({ idempotency_key: requiredField("identificador de la solicitud", [is.uuid()]) })

export const SYLLABUS_ARCHIVE_LIMIT = 200

export const syllabusArchiveSchema = z
  .object({ syllabi: requiredField("sílabos", [is.array(), is.min(1), is.max(SYLLABUS_ARCHIVE_LIMIT)]) })
  .superRefine(async (input, context) => {
    const chosen = itemsAt(input.syllabi, ["syllabi"])
    if (chosen.length > SYLLABUS_ARCHIVE_LIMIT) return
    await checkItems(context, chosen, "sílabo", [is.uuid(), is.distinct()], { required: true })
  })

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
