import type { PrismaService } from "../../prisma/prisma.service"
import type { AppSession } from "../auth/types"
import { isPhpArray, type PhpRecord } from "../configuration/phpValues"
import { PREVIEW_FAILED } from "../configuration/templateEditorRoutes"
import { NO_DOCUMENT, pdfResponse } from "../configuration/templateFormRoutes"
import { TemplateValidationError } from "../configuration/templateRuntime"
import { createDocumentStore } from "../documents/revisionDocumentsStore"
import { signatureQrImages } from "../documents/syllabusExport"
import { snapshotPdfOn, type WordChoice } from "../documents/syllabusExportStore"
import { buildSyllabusSnapshot } from "../documents/syllabusSnapshot"
import { createSnapshotSource } from "../documents/syllabusSnapshotStore"
import { HttpFailure } from "../http/failures"
import { storageWriter } from "../http/storageWriter"
import { aborted, jsonError, validationError } from "../http/responses"
import { mayViewCurrent } from "./policy"
import { frozenSnapshot, latestRevision, type DetailSyllabus, type SyllabusDetailStore } from "./syllabusDetail"
import { createSyllabusDetailStore } from "./syllabusDetailQueries"

export type ApprovedPdf = { state: "ready"; pdf: Buffer } | { state: "preparing" } | null

export type SyllabusPdfDeps = {
  store: Pick<SyllabusDetailStore, "revisions" | "revisionSnapshot" | "signedFacts" | "signatures">
  draft: (syllabusId: string) => Promise<PhpRecord>
  pdf: (snapshot: PhpRecord, word: WordChoice, images?: Record<string, Buffer>) => Promise<Buffer>
  approvedPdf: (revisionId: string) => Promise<ApprovedPdf>
}

const PREPARING = "El PDF del sílabo aprobado se está preparando. Inténtelo de nuevo en un momento."

function approvedPdfOn(prisma: PrismaService): SyllabusPdfDeps["approvedPdf"] {
  const documents = createDocumentStore(prisma)
  return async (revisionId) => {
    const exports = await documents.artifacts(revisionId)
    const done = exports.find((item) => item.state === "completado")
    if (done !== undefined) {
      const artifact = await documents.artifact(done.id)
      if (artifact?.object?.disk === "private") {
        try {
          return { state: "ready", pdf: await storageWriter().get("private", artifact.object.path) }
        } catch {
          return null
        }
      }
      return null
    }
    return exports.some((item) => item.state === "pendiente" || item.state === "en_ejecucion") ? { state: "preparing" } : null
  }
}

export function defaultSyllabusPdfDeps(prisma: PrismaService): SyllabusPdfDeps {
  return {
    store: createSyllabusDetailStore(prisma),
    draft: (syllabusId) => buildSyllabusSnapshot(syllabusId, createSnapshotSource(prisma)),
    pdf: snapshotPdfOn(prisma),
    approvedPdf: approvedPdfOn(prisma),
  }
}

async function shownSnapshot(syllabus: DetailSyllabus, { store, draft }: SyllabusPdfDeps): Promise<PhpRecord> {
  const latest = latestRevision(await store.revisions(syllabus.id))
  return (await frozenSnapshot(syllabus, latest, await store.signatures(syllabus.id, latest?.id), store)) ?? draft(syllabus.id)
}

/** Un sílabo en revisión se ve con el Word actual mientras su proceso sigue; con el proceso finalizado, con el que se envió. */
export const reviewedWithCurrentWord = (syllabus: Pick<DetailSyllabus, "state" | "convocationState">): boolean => syllabus.state === "en_revision" && syllabus.convocationState !== "cerrado"

export async function teacherSyllabusPdfFor(session: AppSession, syllabus: DetailSyllabus, deps: SyllabusPdfDeps): Promise<Response> {
  if (!mayViewCurrent(session, syllabus)) return aborted(403)
  let snapshot: PhpRecord
  try {
    if (syllabus.state === "aprobado") {
      const latest = latestRevision(await deps.store.revisions(syllabus.id))
      const stored = latest === null ? null : await deps.approvedPdf(latest.id)
      if (stored?.state === "ready") return pdfResponse(stored.pdf, "silabo.pdf")
      if (stored?.state === "preparing") return jsonError(409, PREPARING)
    }
    snapshot = await shownSnapshot(syllabus, deps)
  } catch (error) {
    if (error instanceof HttpFailure) return error.response
    if (error instanceof TemplateValidationError) return validationError(error.errors)
    throw error
  }
  const latest = latestRevision(await deps.store.revisions(syllabus.id))
  const images = await signatureQrImages(snapshot, await deps.store.signatures(syllabus.id, latest?.id))
  return snapshotPdfResponse(snapshot, reviewedWithCurrentWord(syllabus) ? "current" : "pinned", deps.pdf, { syllabus: syllabus.id }, images)
}

export async function snapshotPdfResponse(snapshot: PhpRecord, word: WordChoice, pdf: SyllabusPdfDeps["pdf"], context: Record<string, string>, images?: Record<string, Buffer>): Promise<Response> {
  if (!isPhpArray(snapshot.word_document)) return jsonError(404, NO_DOCUMENT)
  try {
    return pdfResponse(await pdf(snapshot, word, images), "silabo.pdf")
  } catch (error) {
    console.warn("No se pudo preparar la vista previa del sílabo.", { ...context, error: error instanceof Error ? error.message : String(error) })
    return jsonError(503, PREVIEW_FAILED)
  }
}
