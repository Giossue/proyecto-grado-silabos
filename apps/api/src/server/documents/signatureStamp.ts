import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib"
import QRCode from "qrcode"
import type { SignatureRecord } from "../syllabus/snapshotDocuments"

const ROLE_LABELS: Record<string, string> = { docente: "Docente", coordinacion: "Coordinación", biblioteca: "Biblioteca" }
const ROLE_ORDER = ["coordinacion", "biblioteca", "docente"]
const MARGIN = 48
const QR_SIZE = 84
const ROW_HEIGHT = QR_SIZE + 22
const DATE = new Intl.DateTimeFormat("es-EC", { dateStyle: "long", timeStyle: "short", timeZone: "America/Guayaquil" })

export function verificationUrl(baseUrl: string, code: string): string {
  return `${baseUrl.replace(/(?<!\/)\/+$/, "")}/verificar/firma/${code}`
}

function printable(font: PDFFont, text: string): string {
  return [...text].map((char) => (font.getCharacterSet().includes(char.codePointAt(0) ?? 0) ? char : "?")).join("")
}

export function signatureQr(baseUrl: string, code: string): Promise<Buffer> {
  return QRCode.toBuffer(verificationUrl(baseUrl, code), { margin: 1, width: 240 })
}

export async function stampSignatures(pdf: Buffer, signatures: readonly SignatureRecord[], baseUrl: string): Promise<Buffer> {
  const signed = signatures
    .filter((signature): signature is SignatureRecord & { code: string } => typeof signature.code === "string" && signature.code !== "")
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.signedAt - b.signedAt)
  if (signed.length === 0) return pdf

  const document = await PDFDocument.load(pdf, { updateMetadata: false })
  const last = document.getPage(document.getPageCount() - 1)
  const { width, height } = last.getSize()
  const regular = await document.embedFont(StandardFonts.Helvetica)
  const bold = await document.embedFont(StandardFonts.HelveticaBold)
  const perPage = Math.max(1, Math.floor((height - MARGIN * 2 - 56) / ROW_HEIGHT))

  for (let start = 0; start < signed.length; start += perPage) {
    const page = document.addPage([width, height])
    page.drawText("Firmas electrónicas", { x: MARGIN, y: height - MARGIN - 14, size: 16, font: bold })
    page.drawText("Escanee el código QR para verificar cada firma en el sistema de sílabos.", { x: MARGIN, y: height - MARGIN - 34, size: 9, font: regular, color: rgb(0.35, 0.35, 0.35) })
    for (const [index, signature] of signed.slice(start, start + perPage).entries()) {
      const top = height - MARGIN - 56 - index * ROW_HEIGHT
      const qr = await document.embedPng(await signatureQr(baseUrl, signature.code))
      page.drawImage(qr, { x: MARGIN, y: top - QR_SIZE, width: QR_SIZE, height: QR_SIZE })
      const text = MARGIN + QR_SIZE + 16
      const lines: [string, PDFFont, number][] = [
        [ROLE_LABELS[signature.role] ?? signature.role, bold, 12],
        [`Firmante: ${signature.certificateName}`, regular, 10],
        [`Fecha: ${DATE.format(new Date(signature.signedAt * 1000))}`, regular, 10],
        [`Código: ${signature.code}`, regular, 9],
      ]
      lines.forEach(([line, font, size], i) => page.drawText(printable(font, line), { x: text, y: top - 14 - i * 16, size, font }))
    }
  }
  return Buffer.from(await document.save())
}
