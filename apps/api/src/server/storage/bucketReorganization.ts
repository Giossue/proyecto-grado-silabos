import { INSTITUTION_LOGO_PATH } from "../configuration/templateLogo"
import { PREVIEW_ROOT, previewOwnerOf, syllabusFile, type PreviewOwner } from "../documents/pdfCache"
import { pathName } from "../documents/slug"
import { supportDocumentsFolder } from "../documents/supportDocumentsFolder"
import { TUTORIALS_FOLDER } from "../operations/tutorialMusic"

export type StoredFileRow = { id: string; disk: string; path: string }
export type SupportDocumentRow = { title: string; faculty: string; career: string | null; fileIds: string[] }
export type ExportRow = { fileId: string; revisionNumber: number; context: unknown; fallback: PreviewOwner }

export type FileMove = { id: string; from: string; to: string }
export type BucketPlan = { moves: FileMove[]; removedKeys: string[] }

export type ReorganizationInput = { files: StoredFileRow[]; supportDocuments: SupportDocumentRow[]; exports: ExportRow[]; bucketKeys: string[] }

const ROOT_DISKS = ["private", "local"]
const TEMPLATE_WORD = /^plantillas\/(?:plantilla|formato-silabo)-(.+)\.docx$/
const basename = (path: string): string => path.slice(path.lastIndexOf("/") + 1)

const isNewPreview = (key: string): boolean => key.startsWith(`${PREVIEW_ROOT}/`) && key.split("/").length > 3

function freeName(wanted: string, taken: Set<string>): string {
  const dot = wanted.lastIndexOf(".")
  const stem = dot > wanted.lastIndexOf("/") ? wanted.slice(0, dot) : wanted
  const extension = dot > wanted.lastIndexOf("/") ? wanted.slice(dot) : ""
  for (let copy = 1; ; copy++) {
    const candidate = copy === 1 ? wanted : `${stem}-${copy}${extension}`
    if (!taken.has(candidate)) return candidate
  }
}

export function planBucketReorganization(input: ReorganizationInput): BucketPlan {
  const files = new Map(input.files.filter((file) => ROOT_DISKS.includes(file.disk)).map((file) => [file.id, file]))
  const targets = new Map<string, string>()

  const supportFolders = new Set<string>()
  for (const document of input.supportDocuments) {
    const parent = supportDocumentsFolder(document.career === null ? null : { faculty: document.faculty, career: document.career })
    const folder = freeName(`${parent}/${pathName(document.title, "documento")}`, supportFolders)
    supportFolders.add(folder)
    const inFolder = new Set<string>()
    for (const id of document.fileIds) {
      const file = files.get(id)
      if (file === undefined || targets.has(id)) continue
      const to = freeName(`${folder}/${basename(file.path)}`, inFolder)
      inFolder.add(to)
      targets.set(id, to)
    }
  }

  const exportPaths = new Set<string>()
  for (const row of [...input.exports].sort((a, b) => a.revisionNumber - b.revisionNumber)) {
    if (!files.has(row.fileId) || targets.has(row.fileId)) continue
    const to = freeName(`silabos/${syllabusFile(previewOwnerOf(row.context) ?? row.fallback)}.pdf`, exportPaths)
    exportPaths.add(to)
    targets.set(row.fileId, to)
  }

  for (const file of files.values()) {
    const word = TEMPLATE_WORD.exec(file.path)
    if (word !== null && !targets.has(file.id)) targets.set(file.id, `formato-silabo/plantilla-${word[1]}.docx`)
  }

  const kept = new Set([...files.values()].map((file) => targets.get(file.id) ?? file.path))
  const moves = [...targets].map(([id, to]) => ({ id, from: files.get(id)!.path, to })).filter((move) => move.from !== move.to)
  const moved = new Set(moves.map((move) => move.from))
  const removedKeys = input.bucketKeys.filter((key) => key !== INSTITUTION_LOGO_PATH && !key.startsWith("public/") && !key.startsWith(TUTORIALS_FOLDER) && !isNewPreview(key) && !kept.has(key) && !moved.has(key))
  return { moves, removedKeys }
}
