import { DEEPSEEK_READER } from "@silabos/shared/lib/assistantProviders"
import { isRecord } from "../configuration/phpValues"
import { inBatches } from "../shared/batches"
import type { AiConfig } from "./config"
import { DEEPSEEK_API, deepseekUsage } from "./gateway"
import { picturesOf, type PagePictures } from "./pdfPictures"
import { DocumentReaderCut, DocumentReaderUnavailable, envelopeOf, heading, INVALID_ANSWER, items, JSON_HEADERS, OUTPUT_TOKENS, textOf, type ReadRequest, type Send, type Spent, type UploadedFiles, type WholeDocument } from "./reading"

export type Pictures = (pdf: Buffer, options?: { every?: boolean }) => Promise<PagePictures[]>
type UploadedPage = { page: number; images: string[] }
type Uploaded = { pdf: string | null; pages: UploadedPage[] }

export const UPLOAD_SECONDS = 7 * 86400
export const PICTURES_PER_READING = 96

const THINKING = { thinking: { type: "enabled" }, reasoning_effort: "low" }
const CACHE_MARGIN_SECONDS = 3600
const RETRY_SECONDS = 3600
const UPLOADS_AT_ONCE = 6
const FILE_GONE = [400, 404]
const UNREADABLE = [400, 413]
const PASSING = [408, 500, 504]
const PICTURES_NOTE = "Estas páginas van además como imagen. Si el texto y la imagen de una página no coinciden, vale la imagen, y no hace falta decirlo."
const ONLY_PICTURES = "No se pudo sacar su texto: solo van, como imagen, las páginas que siguen. Si lo que buscas no está en ellas, di que no pudiste ver el documento completo."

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

export async function readWithDeepseek(config: AiConfig, request: ReadRequest, send: Send, signal: AbortSignal, files: UploadedFiles, spent: Spent, pictures: Pictures = picturesOf): Promise<string> {
  const authorization = { Authorization: `Bearer ${config.apiKey.trim()}` }
  const keyOf = (document: WholeDocument): string => `lector:deepseek:partes:${document.fileId}`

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

  async function upload(document: WholeDocument): Promise<Uploaded> {
    const [response, found] = await Promise.all([post(document.pdf, "rich_layout_recognition", "application/pdf", "documento.pdf"), orNull(pictures(document.pdf))])
    const passing = PASSING.includes(response.status)
    const unreadable = passing || UNREADABLE.includes(response.status)
    const seen = unreadable ? await orNull(pictures(document.pdf, { every: true })) : found
    const pages = seen === null ? null : await orNull(uploadPictures(seen))
    const uploaded: Uploaded = { pdf: unreadable && pages !== null && pages.length > 0 ? null : await idOf(response), pages: pages ?? [] }
    await files.set(keyOf(document), JSON.stringify(uploaded), pages === null || passing ? RETRY_SECONDS : UPLOAD_SECONDS - CACHE_MARGIN_SECONDS)
    return uploaded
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
