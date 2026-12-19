import type { SnapshotSection } from "@/api/reviews"

export type ReviewField = { id: string; section_key: string; field_key: string; label: string; texts: string[] }

export type PdfTextItem = { text: string; y: number }

export type FieldSpot = { page: number; y: number }

const KEY_LENGTH = 20

const MIN_LABEL = 6

const MIN_TEXT = 10

const CANDIDATES = 12

const BULLETS = /[•◦▪▫■□●○‣⁃∙\uF000-\uF0FF]/gu

function stringsOf(value: unknown): string[] {
  if (typeof value === "string") return [value]
  if (Array.isArray(value)) return value.flatMap(stringsOf)
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(stringsOf)
  return []
}

export function fieldTexts(node: unknown): string[] {
  if (node === null || typeof node !== "object") return []
  const current = node as { type?: unknown; text?: unknown; content?: unknown; attrs?: { value?: unknown; table?: unknown } }
  if (current.type === "text") return typeof current.text === "string" ? [current.text] : []
  const own = current.type === "response" ? [...stringsOf(current.attrs?.value), ...fieldTexts(current.attrs?.table)] : []
  return [...own, ...(Array.isArray(current.content) ? current.content.flatMap(fieldTexts) : [])]
}

export const loose = (text: string): string => text.normalize("NFKC").replace(BULLETS, "").replace(/[\s"'“”‘’«»]+/gu, "").toLocaleLowerCase("es")

export function commentableFields(sections: SnapshotSection[]): ReviewField[] {
  return sections.flatMap((section) =>
    section.fields
      .filter((field) => field.commentable)
      .map((field) => ({ id: `${section.key}.${field.key}`, section_key: section.key, field_key: field.key, label: field.label.trim() || section.title, texts: fieldTexts(field.value) })),
  )
}

export function stackedSpots(spots: Map<string, FieldSpot>, gap = 0.008): Map<string, number> {
  const columns = new Map<string, number>()
  const placed = [...spots.entries()].sort(([, one], [, other]) => one.page - other.page || one.y - other.y)
  placed.forEach(([id, spot], index) => {
    const previous = placed[index - 1]
    const near = previous !== undefined && previous[1].page === spot.page && spot.y - previous[1].y < gap
    columns.set(id, near ? (columns.get(previous[0]) ?? 0) + 1 : 0)
  })
  return columns
}

const firstAfter = (joined: string, keys: string[], from: number): { at: number; key: string } | null =>
  keys.reduce<{ at: number; key: string } | null>((best, key) => {
    const at = joined.indexOf(key, from)
    return at !== -1 && (best === null || at < best.at) ? { at, key } : best
  }, null)

const keysOf = (texts: string[], minimum: number): string[] => [...new Set(texts.map((text) => loose(text).slice(0, KEY_LENGTH)).filter((key) => key.length >= minimum))].slice(0, CANDIDATES)

export function placeFields(pages: PdfTextItem[][], fields: Pick<ReviewField, "id" | "label" | "texts">[]): Map<string, FieldSpot> {
  const owners: FieldSpot[] = []
  let joined = ""
  pages.forEach((items, index) => {
    for (const item of items) {
      const piece = loose(item.text)
      joined += piece
      for (let character = 0; character < piece.length; character++) owners.push({ page: index + 1, y: item.y })
    }
  })
  const spots = new Map<string, FieldSpot>()
  let cursor = 0
  for (const field of fields) {
    const keys = [...keysOf([field.label], MIN_LABEL), ...keysOf(field.texts, MIN_TEXT)]
    const found = firstAfter(joined, keys, cursor) ?? firstAfter(joined, keys, 0)
    const spot = found === null ? undefined : owners[found.at]
    if (found === null || spot === undefined) continue
    spots.set(field.id, spot)
    cursor = Math.max(...keys.map((key) => {
      const at = joined.indexOf(key, found.at)
      return at === -1 ? found.at + found.key.length : at + key.length
    }))
  }
  return spots
}
