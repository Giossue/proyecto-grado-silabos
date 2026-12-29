import { stableJson } from "@/lib/stableJson"

/** Una respuesta que el servidor todavía no confirma, guardada en este navegador. */
export type UnsavedAnswer = {
  label: string
  answer: unknown
  /** Lo último que el servidor tenía de esta respuesta: dice si alguien la cambió después. */
  base: string
  /** Lo que se intentó guardar sin recibir respuesta: si el servidor ya lo tiene, nadie más cambió nada. */
  tried?: string[]
  /** Cuántas veces se había enviado el sílabo. */
  sent: number
  at: number
}

type Held = Record<string, UnsavedAnswer>

const PREFIX = "silabos-sin-guardar:"
export const FORGOTTEN_AFTER_MS = 60 * 24 * 60 * 60 * 1000

const isAnswer = (value: unknown): value is UnsavedAnswer =>
  typeof value === "object" && value !== null && typeof (value as UnsavedAnswer).base === "string" && typeof (value as UnsavedAnswer).at === "number"

const read = (key: string): Held => {
  try {
    const held: unknown = JSON.parse(window.localStorage.getItem(key) ?? "{}")
    return typeof held === "object" && held !== null ? Object.fromEntries(Object.entries(held).filter((entry): entry is [string, UnsavedAnswer] => isAnswer(entry[1]))) : {}
  } catch {
    return {}
  }
}

const write = (key: string, held: Held): void => {
  try {
    if (Object.keys(held).length === 0) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(held))
  } catch {}
}

export const storedKeys = (start: string): string[] => {
  try {
    return Object.keys(window.localStorage).filter((key) => key.startsWith(start))
  } catch {
    return []
  }
}

const without = (held: Held, fieldId: string): Held => Object.fromEntries(Object.entries(held).filter(([id]) => id !== fieldId))

export type UnsavedAnswers = {
  all: () => Held
  keep: (fieldId: string, answer: Omit<UnsavedAnswer, "at" | "tried">) => void
  /** Se manda `answer` al servidor; puede llegar aunque la respuesta se pierda. */
  trying: (fieldId: string, answer: unknown) => void
  /** El servidor ya tiene `saved`: se olvida, salvo que se haya seguido escribiendo. */
  settle: (fieldId: string, saved: unknown) => void
  forget: (fieldId: string) => void
}

export const unsavedAnswers = (userId: string, syllabusId: string): UnsavedAnswers => {
  const key = `${PREFIX}${userId}:${syllabusId}`
  const forget = (fieldId: string): void => write(key, without(read(key), fieldId))
  return {
    all: () => read(key),
    keep: (fieldId, answer) => {
      const held = read(key)
      const tried = held[fieldId]?.tried ?? []
      if (stableJson(answer.answer) === answer.base && tried.length === 0) forget(fieldId)
      else write(key, { ...held, [fieldId]: { ...answer, ...(tried.length > 0 ? { tried } : {}), at: Date.now() } })
    },
    trying: (fieldId, answer) => {
      const held = read(key)
      const own = held[fieldId]
      if (own) write(key, { ...held, [fieldId]: { ...own, tried: [...new Set([...(own.tried ?? []), stableJson(answer)])] } })
    },
    settle: (fieldId, saved) => {
      const held = read(key)
      const own = held[fieldId]
      if (!own) return
      write(key, stableJson(own.answer) === stableJson(saved) ? without(held, fieldId) : { ...held, [fieldId]: { label: own.label, answer: own.answer, sent: own.sent, at: own.at, base: stableJson(saved) } })
    },
    forget,
  }
}

export const hasUnsavedAnswers = (userId: string): boolean => storedKeys(`${PREFIX}${userId}:`).some((key) => Object.keys(read(key)).length > 0)

export const forgetUnsavedAnswers = (userId: string): void => {
  for (const key of storedKeys(`${PREFIX}${userId}:`)) write(key, {})
}

export const forgetOldUnsavedAnswers = (now = Date.now()): void => {
  for (const key of storedKeys(PREFIX)) {
    const held = read(key)
    const recent = Object.fromEntries(Object.entries(held).filter(([, answer]) => now - answer.at < FORGOTTEN_AFTER_MS))
    if (Object.keys(recent).length < Object.keys(held).length) write(key, recent)
  }
}
