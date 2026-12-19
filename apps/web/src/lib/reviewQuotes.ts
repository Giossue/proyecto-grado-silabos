import { quoteWithin } from "@silabos/shared/lib/correctionComments"
import { CORRECTION_QUOTE_MAX } from "@silabos/shared/schemas/syllabus"
import type { SnapshotSection } from "@/api/reviews"

export type QuoteAnchor = {
  section_key: string
  field_key: string
  label: string
  quote: string | null
}

const MIN_LETTERS = 3

const BULLETS = /[•◦▪▫■□●○‣⁃∙-]/gu

const NUMBERING = /(^|\s)(\d+|[a-zA-Z]|[ivxlcdmIVXLCDM]+)[.)](?=\s)/gu

export function writtenText(node: unknown): string {
  if (node === null || typeof node !== "object") return ""
  const current = node as { type?: unknown; text?: unknown; content?: unknown }
  if (current.type === "text") return typeof current.text === "string" ? current.text : ""
  return Array.isArray(current.content) ? current.content.map(writtenText).join(" ") : ""
}

const collapsed = (text: string): string => text.replace(/\s+/gu, " ").trim()

const loose = (text: string): string => text.normalize("NFKC").replace(BULLETS, "").replace(/[\s"'“”‘’«»]+/gu, "").toLocaleLowerCase("es")

export function quoteCandidates(selected: string): string[] {
  const plain = collapsed(selected)
  const withoutBullets = collapsed(plain.replace(BULLETS, " "))
  const withoutNumbers = collapsed(withoutBullets.replace(NUMBERING, "$1"))
  return [...new Set([plain, withoutBullets, withoutNumbers])].filter((candidate) => candidate.replace(/[^\p{L}\p{N}]/gu, "").length >= MIN_LETTERS)
}

const fitted = (quote: string): string => (quote.length > CORRECTION_QUOTE_MAX ? quote.slice(0, CORRECTION_QUOTE_MAX).trimEnd() : quote)

export function anchorOfSelection(sections: SnapshotSection[], selected: string): QuoteAnchor | null {
  const candidates = quoteCandidates(selected)
  if (candidates.length === 0) return null
  const fields = sections.flatMap((section) =>
    section.fields
      .filter((field) => field.commentable)
      .map((field) => ({ section_key: section.key, field_key: field.key, label: field.label.trim() || section.title, text: writtenText(field.value) })),
  )
  for (const field of fields) {
    const exact = candidates.find((candidate) => quoteWithin(field.text, candidate))
    if (exact !== undefined) return { section_key: field.section_key, field_key: field.field_key, label: field.label, quote: fitted(exact) }
  }
  for (const field of fields) {
    const text = loose(field.text)
    if (candidates.some((candidate) => text.includes(loose(candidate)))) return { section_key: field.section_key, field_key: field.field_key, label: field.label, quote: null }
  }
  return null
}
