import { createHash } from "node:crypto"
import JSZip from "jszip"
import type { FileStorage } from "../http/storageWriter"
import { pathName } from "./slug"

export const PDF_CACHE_DISK = "private"

export type PdfCacheStorage = Pick<FileStorage, "exists" | "get" | "put"> & Partial<Pick<FileStorage, "deleteDirectory">>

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

export const PREVIEW_ROOT = "vistas-previas"

export type PreviewOwner = { period: string; faculty: string; career: string; subject: string; parallel: string }

export const previewPeriodFolder = (period: string): string => `${PREVIEW_ROOT}/${pathName(period, "periodo")}`

export const syllabusFile = (owner: PreviewOwner): string =>
  `${pathName(owner.period, "periodo")}/${pathName(owner.faculty, "facultad")}/${pathName(owner.career, "carrera")}/${pathName(owner.subject, "materia")}-${pathName(owner.parallel, "paralelo")}`

export const previewFolder = (owner: PreviewOwner): string => `${PREVIEW_ROOT}/${syllabusFile(owner)}`

const textAt = (source: unknown, ...keys: string[]): string => {
  let value: unknown = source
  for (const key of keys) value = typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined
  return typeof value === "string" ? value : ""
}

export function previewOwnerOf(context: unknown): PreviewOwner | null {
  const owner = {
    period: textAt(context, "scheduled_subject", "period"),
    faculty: textAt(context, "career", "faculty"),
    career: textAt(context, "career", "name"),
    subject: textAt(context, "subject", "name"),
    parallel: textAt(context, "parallel", "code"),
  }
  return owner.period === "" || owner.subject === "" ? null : owner
}

export const cachedPdfPath = (fingerprint: string, owner: PreviewOwner | null = null): string =>
  `${owner === null ? PREVIEW_ROOT : previewFolder(owner)}/${fingerprint}.pdf`

export async function cachedPdf(docx: Buffer, convert: () => Promise<Buffer>, storage: PdfCacheStorage, owner: PreviewOwner | null = null): Promise<Buffer> {
  const path = cachedPdfPath(await docxFingerprint(docx), owner)
  if (await storage.exists(PDF_CACHE_DISK, path).catch(() => false)) {
    const kept = await storage.get(PDF_CACHE_DISK, path).catch(() => null)
    if (kept !== null) return kept
  }
  const pdf = await convert()
  if (owner !== null) await storage.deleteDirectory?.(PDF_CACHE_DISK, previewFolder(owner)).catch(() => undefined)
  await storage.put(PDF_CACHE_DISK, path, pdf).catch(() => undefined)
  return pdf
}
