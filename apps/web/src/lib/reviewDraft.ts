import { useMemo, useSyncExternalStore } from "react"
import { FORGOTTEN_AFTER_MS, storedKeys } from "@/lib/unsavedAnswers"

export type HeldComment = { id: string; text: string }

type Draft = { comments: HeldComment[]; note: string }

type Held = Draft & { at: number }

const PREFIX = "silabos:comentarios-sin-enviar:"

const notStored = new Map<string, string>()
const listeners = new Set<() => void>()

const keyOf = (userId: string, revisionId: string): string => `${PREFIX}${userId}:${revisionId}`

const isComment = (value: unknown): value is HeldComment =>
  typeof value === "object" && value !== null && typeof (value as HeldComment).id === "string" && typeof (value as HeldComment).text === "string"

const parse = (raw: string | null): Held => {
  let found: Partial<Held> | null = null
  try {
    found = JSON.parse(raw ?? "null") as Partial<Held> | null
  } catch {
    found = null
  }
  return {
    comments: Array.isArray(found?.comments) ? found.comments.filter(isComment) : [],
    note: typeof found?.note === "string" ? found.note : "",
    at: typeof found?.at === "number" ? found.at : 0,
  }
}

const rawOf = (key: string): string | null => {
  const held = notStored.get(key)
  if (held !== undefined) return held
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

const isEmpty = ({ comments, note }: Draft): boolean => comments.length === 0 && note.trim() === ""

const store = (key: string, draft: Draft): void => {
  const raw = isEmpty(draft) ? null : JSON.stringify({ ...draft, at: Date.now() })
  notStored.delete(key)
  try {
    if (raw === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, raw)
  } catch {
    if (raw !== null) notStored.set(key, raw)
  }
  listeners.forEach((listener) => listener())
}

const heldKeys = (start: string): string[] => [...storedKeys(start), ...[...notStored.keys()].filter((key) => key.startsWith(start))]

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

export const reviewDraft = (userId: string, revisionId: string) => {
  const key = keyOf(userId, revisionId)
  const change = (next: (draft: Draft) => Partial<Draft>): void => {
    const { comments, note } = parse(rawOf(key))
    store(key, { comments, note, ...next({ comments, note }) })
  }
  return {
    comment: (id: string, text: string): void =>
      change(({ comments }) => ({ comments: comments.some((held) => held.id === id) ? comments.map((held) => (held.id === id ? { id, text } : held)) : [...comments, { id, text }] })),
    uncomment: (id: string): void => change(({ comments }) => ({ comments: comments.filter((held) => held.id !== id) })),
    writeNote: (note: string): void => change(() => ({ note })),
    forget: (): void => store(key, { comments: [], note: "" }),
  }
}

export const useReviewDraft = (userId: string, revisionId: string): Draft & { atRisk: boolean } => {
  const key = keyOf(userId, revisionId)
  const raw = useSyncExternalStore(
    subscribe,
    () => rawOf(key),
    () => null,
  )
  return useMemo(() => ({ ...parse(raw), atRisk: notStored.has(key) }), [key, raw])
}

export const hasReviewDrafts = (userId: string): boolean => heldKeys(`${PREFIX}${userId}:`).some((key) => !isEmpty(parse(rawOf(key))))

export const forgetReviewDrafts = (userId: string): void => {
  for (const key of heldKeys(`${PREFIX}${userId}:`)) store(key, { comments: [], note: "" })
}

export const forgetOldReviewDrafts = (now = Date.now()): void => {
  for (const key of heldKeys(PREFIX)) if (now - parse(rawOf(key)).at >= FORGOTTEN_AFTER_MS) store(key, { comments: [], note: "" })
}
