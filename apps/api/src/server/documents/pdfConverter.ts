import { createHash } from "node:crypto"
import { PDFDocument } from "pdf-lib"
import { createTurns, type Release } from "./conversionTurns"

export type ConverterSettings = { url: string; timeoutSeconds: number; concurrency?: number }
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>

type Env = Record<string, string | undefined>

const DEFAULT_CONCURRENCY = 2

export function converterSettings(env: Env = process.env): ConverterSettings {
  const timeout = Number.parseInt(env.COLLABORA_TIMEOUT ?? "90", 10)
  const concurrency = Number(env.COLLABORA_CONCURRENCY ?? DEFAULT_CONCURRENCY)
  return { url: (env.COLLABORA_URL ?? "").replace(/(?<!\/)\/+$/, ""), timeoutSeconds: Number.isNaN(timeout) ? 0 : timeout, concurrency: Number.isInteger(concurrency) && concurrency > 0 ? concurrency : DEFAULT_CONCURRENCY }
}

export function converterEnabled(settings: ConverterSettings): boolean {
  return settings.url !== ""
}

function pdfDate(generatedAt: string): string {
  const time = Date.parse(generatedAt)
  const moment = new Date(Number.isNaN(time) ? 0 : Math.floor(time / 1000) * 1000)
  const pad = (value: number) => String(value).padStart(2, "0")
  return `D:${moment.getUTCFullYear()}${pad(moment.getUTCMonth() + 1)}${pad(moment.getUTCDate())}${pad(moment.getUTCHours())}${pad(moment.getUTCMinutes())}${pad(moment.getUTCSeconds())}`
}

function fit(hex: string, length: number): string {
  return hex.toUpperCase().repeat(Math.ceil(length / 32) + 1).slice(0, length)
}

export function stabilizePdf(pdf: Buffer, docx: Buffer, generatedAt: string): Buffer {
  const date = pdfDate(generatedAt)
  const dated = pdf
    .toString("latin1")
    .replace(/\/(CreationDate|ModDate)\s*\((D:[0-9]{14}[^)]*)\)/g, (_match, name: string, value: string) => `/${name}(${`${date}Z00'00'`.padEnd(value.length, " ")})`)
  const id = createHash("md5").update(docx).digest("hex")
  const stable = dated.replace(/\/ID\s*\[\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\]/g, (match, first: string, second: string) =>
    match.split(first).join(fit(id, first.length)).split(second).join(fit(id, second.length)),
  )
  return Buffer.from(stable, "latin1")
}

const PDF_AUTHOR = "Universidad Estatal de Bolívar"
const PDF_SOFTWARE = "Sistema de sílabos UEB"

async function titled(pdf: Buffer, title: string): Promise<Buffer> {
  try {
    const document = await PDFDocument.load(pdf, { updateMetadata: false })
    document.setTitle(title)
    document.setAuthor(PDF_AUTHOR)
    document.setCreator(PDF_AUTHOR)
    document.setProducer(PDF_SOFTWARE)
    return Buffer.concat([await document.save(), Buffer.from("\n")])
  } catch (error) {
    console.warn("No se pudo poner el título al PDF.", { error: error instanceof Error ? error.message : String(error) })
    return pdf
  }
}

const BUSY_STATUSES = [429, 503]
const MAX_ATTEMPTS = 3
const RETRY_DELAY_MS = 500

const conversionTurn = createTurns()

async function convert(content: Buffer, filename: string, settings: ConverterSettings, fetcher: Fetcher): Promise<Buffer> {
  const form = new FormData()
  form.append("data", new Blob([new Uint8Array(content)]), filename)
  const signal = AbortSignal.timeout(settings.timeoutSeconds * 1000)
  let release: Release | null = null
  let response: Response
  let body: Buffer
  try {
    release = await conversionTurn(settings.concurrency ?? DEFAULT_CONCURRENCY, signal)
    for (let attempt = 1; ; attempt += 1) {
      response = await fetcher(`${settings.url}/cool/convert-to/pdf`, { method: "POST", body: form, signal })
      body = Buffer.from(await response.arrayBuffer())
      if (!BUSY_STATUSES.includes(response.status) || attempt === MAX_ATTEMPTS) break
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
    }
  } catch (error) {
    throw new Error("El servicio de conversión a PDF no respondió.", { cause: error })
  } finally {
    release?.()
  }
  if (!response.ok || !body.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error(`El servicio de conversión a PDF respondió ${response.status}.`)
  return body
}

export async function convertDocx(docx: Buffer, generatedAt: string, settings: ConverterSettings = converterSettings(), fetcher: Fetcher = fetch, title?: string): Promise<Buffer> {
  const pdf = stabilizePdf(await convert(docx, "silabo.docx", settings, fetcher), docx, generatedAt)
  return title === undefined ? pdf : titled(pdf, title)
}

export async function convertFile(content: Buffer, filename: string, settings: ConverterSettings = converterSettings(), fetcher: Fetcher = fetch, title?: string): Promise<Buffer> {
  const pdf = await convert(content, filename, settings, fetcher)
  return title === undefined ? pdf : titled(pdf, title)
}
