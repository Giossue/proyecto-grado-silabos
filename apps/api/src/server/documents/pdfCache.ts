import { createHash } from "node:crypto"
import JSZip from "jszip"
import type { FileStorage } from "../http/storageWriter"

export const PDF_CACHE_DISK = "private"

export type PdfCacheStorage = Pick<FileStorage, "exists" | "get" | "put">

export async function docxFingerprint(docx: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(docx)
  const hash = createHash("sha256")
  for (const name of Object.keys(zip.files).sort()) {
    const entry = zip.files[name]
    if (entry === undefined || entry.dir) continue
    hash.update(name).update("\0").update(await entry.async("nodebuffer")).update("\0")
  }
  return hash.digest("hex")
}

export const cachedPdfPath = (fingerprint: string): string => `vistas-previas/${fingerprint}.pdf`

export async function cachedPdf(docx: Buffer, convert: () => Promise<Buffer>, storage: PdfCacheStorage): Promise<Buffer> {
  const path = cachedPdfPath(await docxFingerprint(docx))
  if (await storage.exists(PDF_CACHE_DISK, path).catch(() => false)) {
    const kept = await storage.get(PDF_CACHE_DISK, path).catch(() => null)
    if (kept !== null) return kept
  }
  const pdf = await convert()
  await storage.put(PDF_CACHE_DISK, path, pdf).catch(() => undefined)
  return pdf
}
