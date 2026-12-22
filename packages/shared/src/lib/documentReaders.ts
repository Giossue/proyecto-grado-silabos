export const DOCUMENT_READERS = ["deepseek", "gemini"] as const

export type DocumentReaderName = (typeof DOCUMENT_READERS)[number]

export const DEFAULT_DOCUMENT_READER: DocumentReaderName = "deepseek"

export const DOCUMENT_READER_NAMES: Record<DocumentReaderName, string> = { deepseek: "DeepSeek", gemini: "Gemini" }

export function documentReaderFrom(value: unknown): DocumentReaderName {
  return DOCUMENT_READERS.find((reader) => reader === value) ?? DEFAULT_DOCUMENT_READER
}
