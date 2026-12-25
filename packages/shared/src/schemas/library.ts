import { z } from "zod"
import { addFailures, checkItems, field, fieldFailures, is, itemsAt, nullableField, requiredField } from "./fields"
import { LIBRARY_SORTS, sortFields } from "./listSort"
import { anyValue } from "./rules"

export const OTHER_REASON = "otro"

export const LIBRARY_COMMENT_REASONS: Record<string, string> = {
  libro_no_disponible: "El libro no está disponible en biblioteca",
  codigo_incorrecto: "El código del libro es incorrecto",
  isbn_incorrecto: "El ISBN es incorrecto",
  edicion_desactualizada: "La edición está desactualizada",
  datos_incompletos: "Los datos de la obra están incompletos",
  [OTHER_REASON]: "Otro motivo",
}

export const OTHER_REASON_MIN = 5

type CommentTexts = { chooseReason: string; chooseBookReason: string; otherRequired: string; otherMin: string }

const SERVER_TEXTS: CommentTexts = {
  chooseReason: "Elija al menos un libro o un motivo.",
  chooseBookReason: "Elija al menos un motivo para este libro.",
  otherRequired: "Escriba el otro motivo.",
  otherMin: "Escriba el otro motivo con al menos 5 caracteres.",
}

const FORM_OTHER = "Escriba el otro motivo (mínimo 5 caracteres)"
const FORM_TEXTS: CommentTexts = {
  chooseReason: "Elija al menos un libro o un motivo",
  chooseBookReason: "Elija al menos un motivo para este libro",
  otherRequired: FORM_OTHER,
  otherMin: FORM_OTHER,
}

export type LibraryBookComment = { field: string; index: number; reasons: string[]; other?: string | null }

const chosenReasons = (reasons: unknown): unknown[] =>
  typeof reasons === "object" && reasons !== null ? Object.values(reasons) : reasons === undefined || reasons === null ? [] : [reasons]

const trimmedOrNull = (value: unknown): unknown => (typeof value === "string" ? value.trim() || null : value)

const reasonChecks = [is.string(), is.distinct(), is.oneOf(Object.keys(LIBRARY_COMMENT_REASONS), "El motivo elegido no es válido.")]

async function checkOther(context: z.RefinementCtx, path: (string | number)[], reasons: unknown, other: unknown, texts: CommentTexts, normalize: (value: unknown) => unknown): Promise<void> {
  const failures = await fieldFailures(normalize(other), "otro motivo", [is.string(), is.min(OTHER_REASON_MIN, texts.otherMin), is.max(1000)], {
    required: chosenReasons(reasons).includes(OTHER_REASON),
    requiredMessage: texts.otherRequired,
    nullable: true,
  })
  addFailures(context, path, failures)
}

function commentSchema(texts: CommentTexts, normalize: (value: unknown) => unknown) {
  return z
    .object({
      reasons: field<string[]>("motivos", [is.array()]),
      other: anyValue<string | null>().optional(),
      books: field<LibraryBookComment[]>("libros", [is.array(), is.max(80)]),
    })
    .superRefine(async (input, context) => {
      const books = chosenReasons(input.books)
      if (chosenReasons(input.reasons).length === 0 && books.length === 0) addFailures(context, ["reasons"], [texts.chooseReason])
      await checkItems(context, itemsAt(input.reasons, ["reasons"]), "motivo", reasonChecks)
      await checkOther(context, ["other"], input.reasons, input.other, texts, normalize)
      for (const [position, book] of books.entries()) {
        const item = typeof book === "object" && book !== null ? (book as Record<string, unknown>) : {}
        addFailures(context, ["books", position, "field"], await fieldFailures(item.field, "libro", [is.string(), is.max(120)], { required: true }))
        addFailures(context, ["books", position, "index"], await fieldFailures(item.index, "posición del libro", [is.integer(), is.min(0)], { required: true }))
        if (chosenReasons(item.reasons).length === 0) addFailures(context, ["books", position, "reasons"], [texts.chooseBookReason])
        await checkItems(context, itemsAt(item.reasons, ["books", String(position), "reasons"]), "motivo", reasonChecks)
        await checkOther(context, ["books", position, "other"], item.reasons, item.other, texts, normalize)
      }
    })
}

export const libraryCommentSchema = commentSchema(SERVER_TEXTS, (value) => value)

export const libraryCommentFormSchema = commentSchema(FORM_TEXTS, trimmedOrNull)

export type LibraryCommentValues = z.input<typeof libraryCommentFormSchema>

export const REVIEW_STATES = ["pendiente", "atendido"]
export const REVIEW_OUTCOMES = ["firmado", "devuelto", "reemplazado"]

export function libraryReviewFiltersSchema(exists: (table: "facultades" | "carreras" | "periodos_academicos") => (value: unknown) => Promise<boolean>) {
  return z.object({
    state: nullableField("estado", [is.string(), is.oneOf([...REVIEW_STATES, ...REVIEW_OUTCOMES])]),
    q: nullableField("búsqueda", [is.string(), is.max(120)]),
    faculty: nullableField("facultad", [is.uuid(), is.existing(exists("facultades"))]),
    career: nullableField("carrera", [is.uuid(), is.existing(exists("carreras"))]),
    period: nullableField("período", [is.uuid(), is.existing(exists("periodos_academicos"))]),
    mine: nullableField("solo mis revisiones", [is.boolean()]),
    ...sortFields(LIBRARY_SORTS),
  })
}

export function catalogSearchSchema(fields: readonly string[], termCharacters: number) {
  return z.object({
    field: requiredField("campo de búsqueda", [is.string(), is.oneOf(fields)]),
    q: requiredField("texto a buscar", [is.string(), is.min(2), is.max(termCharacters)]),
    page: nullableField("página", [is.integer(), is.min(1), is.max(100)]),
  })
}
