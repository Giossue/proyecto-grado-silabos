import { cappedBody } from "../http/cappedBody"
import { isRecord } from "../configuration/phpValues"
import type { AiUsage } from "./gateway"

export type WholeDocument = { number: number; title: string; fileId: string; pdf: Buffer }
export type ReadRequest = { instructions: string; question: string; documents: WholeDocument[]; seconds: number; json?: boolean; output?: number }
export type Spent = (model: string, usage: AiUsage, onlyCheck?: boolean) => void
export type DocumentReader = { read(request: ReadRequest, spent?: Spent): Promise<string> }
export type UploadedFiles = { get(key: string): Promise<string | null>; set(key: string, value: string, seconds: number): Promise<unknown>; forget(key: string): Promise<unknown> }
export type Send = (url: string, init: { headers: Record<string, string>; body: BodyInit }) => Promise<Response>

export class DocumentReaderUnavailable extends Error {}

export class DocumentReaderCut extends DocumentReaderUnavailable {
  constructor() {
    super("la respuesta del lector fue demasiado larga y llegó cortada.")
  }
}

export const OUTPUT_TOKENS = 32768
const MAX_ANSWER_BYTES = 16 * 1024 * 1024

export const INVALID_ANSWER = "el lector de documentos devolvió una respuesta no válida."
export const JSON_HEADERS = { Accept: "application/json", "Content-Type": "application/json" }

export const items = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : [])
export const textOf = (value: unknown): string => (typeof value === "string" ? value : "")
export const heading = (document: Pick<WholeDocument, "number" | "title">): string => `Documento ${document.number}: «${document.title.replace(/\s+/gu, " ").trim()}»`

export async function envelopeOf(response: Response): Promise<Record<string, unknown>> {
  if (response.status < 200 || response.status >= 300) {
    await response.body?.cancel().catch(() => undefined)
    throw new DocumentReaderUnavailable(`el lector de documentos respondió con el código ${response.status}.`)
  }
  let envelope: unknown = null
  try {
    envelope = JSON.parse((await cappedBody(response, MAX_ANSWER_BYTES)) ?? "null")
  } catch {}
  if (!isRecord(envelope)) throw new DocumentReaderUnavailable(INVALID_ANSWER)
  return envelope
}
