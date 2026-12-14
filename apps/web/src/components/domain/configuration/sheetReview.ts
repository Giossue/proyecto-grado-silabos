import type { WordField } from "@/components/domain/configuration/templateWordFields"

export type SheetTableKeys = { titulo: string; claves: string[] }
export type SheetInventory = { claves: string[]; tablas: SheetTableKeys[] }
export type SheetSelection = { clave: string; tabla: SheetTableKeys | null }

export type QuestionState = { field: WordField; placed: boolean; keys: string[] }
export type TableState = { field: WordField; present: string[]; missing: string[]; extra: string[] }
export type SheetReview = { questions: QuestionState[]; missing: QuestionState[]; orphans: string[]; stale: TableState[] }

const NOTICE = "aviso:"
const MARK = "="
const CELL = "/"

const isRequired = (field: WordField): boolean => field.clave.startsWith("formulario:") && field.texto === undefined && field.imagen === undefined

const baseOf = (key: string): string => {
  const cut = key.search(/[/=]/)
  return cut < 0 ? key : key.slice(0, cut)
}

export const cellKeysOf = (field: WordField): string[] => [
  ...new Set((field.tabla?.celdas ?? []).flatMap(({ renglones }) => renglones.flat().flatMap((piece) => ("clave" in piece ? [`formulario:${piece.clave}`] : [])))),
]

export const noticeKey = (key: string): boolean => key.slice(key.indexOf(":") + 1).startsWith(NOTICE)

export const reviewSheet = (fields: WordField[], inventory: SheetInventory): SheetReview => {
  const present = new Set(inventory.claves)
  const titled = new Set(inventory.tablas.map(({ titulo }) => titulo))
  const known = new Set(fields.map(({ clave }) => clave))
  for (const field of fields) for (const key of cellKeysOf(field)) known.add(key)
  const questions = fields.filter(isRequired).map((field): QuestionState => {
    const own = inventory.claves.filter((key) => key === field.clave || key.startsWith(`${field.clave}${MARK}`) || key.startsWith(`${field.clave}${CELL}`))
    return { field, keys: own, placed: own.length > 0 || titled.has(field.clave) }
  })
  const stale = fields.filter((field) => field.tabla !== undefined).flatMap((field): TableState[] => {
    const expected = cellKeysOf(field)
    const now = inventory.claves.filter((key) => key.startsWith(`${field.clave}${CELL}`))
    if (now.length === 0) return []
    const missing = expected.filter((key) => !present.has(key))
    const extra = now.filter((key) => !expected.includes(key))
    return missing.length + extra.length === 0 ? [] : [{ field, present: now, missing, extra }]
  })
  const tables = new Set(fields.filter(({ tabla }) => tabla !== undefined).map(({ clave }) => clave))
  const orphans = [...new Set(inventory.claves.filter((key) => key.startsWith("formulario:") && !known.has(key) && !noticeKey(key) && !tables.has(baseOf(key))))]
  return { questions, missing: questions.filter(({ placed }) => !placed), orphans, stale }
}

export const questionKeyOf = (key: string, fields: WordField[]): string | null => {
  if (key === "" || noticeKey(key)) return null
  const base = baseOf(key)
  return fields.some(({ clave }) => clave === base) ? base : null
}

export const tableStateOf = (selection: SheetSelection | null, review: SheetReview | null, fields: WordField[]): { field: WordField; state: TableState | null } | null => {
  const keys = selection?.tabla?.claves ?? []
  const title = selection?.tabla?.titulo ?? ""
  const own = fields.find(({ clave, tabla }) => tabla !== undefined && (clave === title || keys.some((key) => key.startsWith(`${clave}${CELL}`))))
  return own === undefined ? null : { field: own, state: review?.stale.find(({ field }) => field.clave === own.clave) ?? null }
}
