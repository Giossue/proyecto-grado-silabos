import { DEEPSEEK_READER } from "@silabos/shared/lib/assistantProviders"
import { isRecord } from "../configuration/phpValues"
import { inBatches } from "../shared/batches"
import type { AiConfig } from "./config"
import { DEEPSEEK_API, deepseekUsage } from "./gateway"
import { pageTotal, picturesOf, type PagePictures } from "./pdfPictures"
import { DocumentReaderCut, DocumentReaderUnavailable, envelopeOf, heading, INVALID_ANSWER, items, JSON_HEADERS, OUTPUT_TOKENS, textOf, type ReadRequest, type Send, type Spent, type UploadedFiles, type WholeDocument } from "./reading"

export type Pictures = (pdf: Buffer, options?: { every?: boolean; only?: number[] }) => Promise<PagePictures[]>
export type PageTotal = (pdf: Buffer) => Promise<number>
type UploadedPage = { page: number; images: string[] }
type Uploaded = { pdf: string | null; pages: UploadedPage[] }

export const UPLOAD_SECONDS = 7 * 86400
export const PICTURES_PER_READING = 96

const THINKING = { thinking: { type: "enabled" }, reasoning_effort: "low" }
const CACHE_MARGIN_SECONDS = 3600
const RETRY_SECONDS = 3600
const UPLOADS_AT_ONCE = 6
const MOST_PAGES = 1000
const FILE_GONE = [400, 404]
const UNREADABLE = [400, 413]
const PASSING = [408, 500, 504]
const PICTURES_NOTE = "Estas páginas van como imagen. Si una va también como texto y no coinciden, vale la imagen, y no hace falta decirlo."
const ONLY_PICTURES = "No se pudo sacar su texto: solo van, como imagen, las páginas que siguen. Si lo que buscas no está en ellas, di que no pudiste ver el documento completo."

const PAGES_QUESTION = 'Di qué páginas del documento te llegaron, según el número de página con que viene cada parte. Responde solo un JSON con los tramos seguidos, sin incluir las que no te llegaron, por ejemplo {"recibidas":[[1,7],[10,11]]}.'
const PAGES_OUTPUT = 1000

function receivedPages(answer: string): Set<number> {
  try {
    const parsed: unknown = JSON.parse(answer)
    const stretches = isRecord(parsed) && Array.isArray(parsed.recibidas) ? parsed.recibidas : []
    return new Set(stretches.flatMap((stretch) => (Array.isArray(stretch) && stretch.every((page) => Number.isInteger(page)) && stretch.length === 2 ? Array.from({ length: Math.min(Math.max(stretch[1] - stretch[0] + 1, 0), MOST_PAGES) }, (_, index) => Number(stretch[0]) + index) : [])))
  } catch {
    return new Set()
  }
}

function pictureLabel(document: WholeDocument, { page, images }: UploadedPage): string {
  const parts = images.length - 1
  return `Página ${page} del documento ${document.number}${parts === 0 ? "" : `, completa y después en ${parts} partes que se traslapan, de izquierda a derecha y de arriba abajo`}:`
}

const count = (uploads: Uploaded[]): number => uploads.reduce((sum, { pages }) => sum + pages.reduce((images, page) => images + page.images.length, 0), 0)

function withinReading(uploads: Uploaded[]): Uploaded[] {
  if (count(uploads) <= PICTURES_PER_READING) return uploads
  const given = uploads.map(({ pages }) => Math.min(pages.length, Math.floor(PICTURES_PER_READING / uploads.length)))
  let left = PICTURES_PER_READING - given.reduce((sum, pages) => sum + pages, 0)
  for (const index of uploads.map((_, position) => position).sort((one, other) => Number(uploads[one].pdf !== null) - Number(uploads[other].pdf !== null))) {
    const more = Math.min(left, uploads[index].pages.length - given[index])
    given[index] += more
    left -= more
  }
  return uploads.map(({ pdf, pages }, index) => ({ pdf, pages: pages.slice(0, given[index]).map(({ page, images }) => ({ page, images: images.slice(0, 1) })) }))
}

function rememberedOf(stored: string | null): Uploaded | null {
  if (stored === null) return null
  try {
    const parsed: unknown = JSON.parse(stored)
    if (!isRecord(parsed) || !(parsed.pdf === null || typeof parsed.pdf === "string")) return null
    return { pdf: parsed.pdf, pages: items(parsed.pages).map(({ page, images }) => ({ page: Number(page), images: (Array.isArray(images) ? images : []).filter((id) => typeof id === "string") })) }
  } catch {
    return null
  }
}

export async function readWithDeepseek(config: AiConfig, request: ReadRequest, send: Send, signal: AbortSignal, files: UploadedFiles, spent: Spent, pictures: Pictures = picturesOf, total: PageTotal = pageTotal): Promise<string> {
  const authorization = { Authorization: `Bearer ${config.apiKey.trim()}` }
  const keyOf = (document: WholeDocument): string => `lector:deepseek:paginas:${document.fileId}`

  const post = (bytes: Buffer, purpose: string, type: string, name: string): Promise<Response> => {
    const form = new FormData()
    form.append("purpose", purpose)
    form.append("expires_after[anchor]", "created_at")
    form.append("expires_after[seconds]", String(UPLOAD_SECONDS))
    form.append("file", new Blob([new Uint8Array(bytes)], { type }), name)
    return send(`${DEEPSEEK_API}/files`, { headers: { Accept: "application/json", ...authorization }, body: form })
  }

  const idOf = async (response: Response): Promise<string> => {
    const id = textOf((await envelopeOf(response)).id)
    if (id === "") throw new DocumentReaderUnavailable(INVALID_ANSWER)
    return id
  }

  async function uploadPictures(pages: PagePictures[]): Promise<UploadedPage[]> {
    const images = pages.flatMap(({ page, images: found }) => found.map((image, index) => ({ page, image, index })))
    const ids = await inBatches(images, UPLOADS_AT_ONCE, async ({ page, image, index }) => idOf(await post(image, "user_data", "image/jpeg", `pagina-${page}-${index}.jpg`)))
    return pages.map(({ page }) => ({ page, images: ids.filter((_, index) => images[index].page === page) }))
  }

  const orNull = <T>(work: Promise<T>): Promise<T | null> =>
    work.catch((error: unknown) => {
      if (signal.aborted) throw error
      console.warn(JSON.stringify({ message: "document-pictures-unavailable", error: error instanceof Error ? error.message.split("\n")[0].slice(0, 200) : "" }))
      return null
    })

  async function lostPages(pdf: string, document: WholeDocument): Promise<number[]> {
    const pages = await total(document.pdf)
    if (pages === 0) return []
    const envelope = await envelopeOf(
      await send(`${DEEPSEEK_API}/chat/completions`, {
        headers: { ...JSON_HEADERS, ...authorization },
        body: JSON.stringify({
          model: DEEPSEEK_READER,
          messages: [{ role: "user", content: [{ type: "file", file_id: pdf }, { type: "text", text: PAGES_QUESTION }] }],
          max_tokens: PAGES_OUTPUT,
          thinking: { type: "disabled" },
          response_format: { type: "json_object" },
        }),
      }),
    )
    spent(DEEPSEEK_READER, deepseekUsage(envelope), true)
    const [choice] = items(envelope.choices)
    const received = receivedPages(isRecord(choice?.message) ? textOf(choice.message.content) : "")
    if (received.size === 0) throw new DocumentReaderUnavailable(INVALID_ANSWER)
    return Array.from({ length: pages }, (_, index) => index + 1).filter((page) => !received.has(page))
  }

  async function remember(document: WholeDocument, uploaded: Uploaded, complete: boolean): Promise<Uploaded> {
    await files.set(keyOf(document), JSON.stringify(uploaded), complete ? UPLOAD_SECONDS - CACHE_MARGIN_SECONDS : RETRY_SECONDS)
    return uploaded
  }

  async function onlyPictures(document: WholeDocument, response: Response): Promise<Uploaded> {
    const seen = await orNull(pictures(document.pdf, { every: true }))
    const pages = seen === null ? null : await orNull(uploadPictures(seen))
    const pdf = pages !== null && pages.length > 0 ? null : await idOf(response)
    return remember(document, { pdf, pages: pages ?? [] }, pages !== null && !PASSING.includes(response.status))
  }

  async function upload(document: WholeDocument): Promise<Uploaded> {
    const [response, found] = await Promise.all([post(document.pdf, "rich_layout_recognition", "application/pdf", "documento.pdf"), orNull(pictures(document.pdf))])
    if (PASSING.includes(response.status) || UNREADABLE.includes(response.status)) return onlyPictures(document, response)
    const pdf = await idOf(response)
    const lost = await orNull(lostPages(pdf, document))
    const missing = (lost ?? []).filter((page) => !found?.some((shown) => shown.page === page))
    const recovered = missing.length === 0 ? [] : await orNull(pictures(document.pdf, { only: missing }))
    const pages = await orNull(uploadPictures([...(found ?? []), ...(recovered ?? [])].sort((one, other) => one.page - other.page)))
    return remember(document, { pdf, pages: pages ?? [] }, [found, lost, recovered, pages].every((part) => part !== null))
  }

  const ask = (uploads: Uploaded[]): Promise<Response> => {
    const texts = request.documents.flatMap((document, index) => [
      { type: "text", text: uploads[index].pdf === null ? `${heading(document)}. ${ONLY_PICTURES}` : heading(document) },
      ...(uploads[index].pdf === null ? [] : [{ type: "file", file_id: uploads[index].pdf }]),
    ])
    const images = withinReading(uploads).flatMap(({ pages }, index) => pages.flatMap((page) => [{ type: "text", text: pictureLabel(request.documents[index], page) }, ...page.images.map((id) => ({ type: "file", file_id: id }))]))
    return send(`${DEEPSEEK_API}/chat/completions`, {
      headers: { ...JSON_HEADERS, ...authorization },
      body: JSON.stringify({
        model: DEEPSEEK_READER,
        messages: [
          { role: "system", content: request.instructions },
          { role: "user", content: [...texts, ...(images.length === 0 ? [] : [{ type: "text", text: PICTURES_NOTE }, ...images]), { type: "text", text: request.question }] },
        ],
        max_tokens: request.output ?? OUTPUT_TOKENS,
        ...THINKING,
        ...(request.json ? { response_format: { type: "json_object" } } : {}),
      }),
    })
  }

  const known = await Promise.all(request.documents.map(async (document) => rememberedOf(await files.get(keyOf(document)))))
  let response = await ask(await Promise.all(request.documents.map((document, index) => known[index] ?? upload(document))))
  if (FILE_GONE.includes(response.status) && known.some((uploaded) => uploaded !== null)) {
    await response.body?.cancel().catch(() => undefined)
    await Promise.all(request.documents.map((document) => files.forget(keyOf(document))))
    response = await ask(await Promise.all(request.documents.map(upload)))
  }
  const envelope = await envelopeOf(response)
  spent(DEEPSEEK_READER, deepseekUsage(envelope))
  const [choice] = items(envelope.choices)
  if (choice?.finish_reason === "length") throw new DocumentReaderCut()
  return choice?.finish_reason === "stop" && isRecord(choice.message) ? textOf(choice.message.content) : ""
}
