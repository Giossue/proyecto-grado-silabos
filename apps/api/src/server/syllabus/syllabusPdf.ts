import type { PrismaService } from "../../prisma/prisma.service"
import type { AppSession } from "../auth/types"
import { isPhpArray, type PhpRecord } from "../configuration/phpValues"
import { PREVIEW_FAILED } from "../configuration/templateEditorRoutes"
import { NO_DOCUMENT, pdfResponse } from "../configuration/templateFormRoutes"
import { TemplateValidationError } from "../configuration/templateRuntime"
import { snapshotPdfOn } from "../documents/syllabusExportStore"
import { buildSyllabusSnapshot } from "../documents/syllabusSnapshot"
import { createSnapshotSource } from "../documents/syllabusSnapshotStore"
import { HttpFailure } from "../http/failures"
import { aborted, jsonError, validationError } from "../http/responses"
import { mayView } from "./policy"
import { frozenSnapshot, latestRevision, type DetailSyllabus, type SyllabusDetailStore } from "./syllabusDetail"
import { createSyllabusDetailStore } from "./syllabusDetailQueries"

export type SyllabusPdfDeps = {
  store: Pick<SyllabusDetailStore, "revisions" | "revisionSnapshot" | "signedFacts" | "signatures">
  draft: (syllabusId: string) => Promise<PhpRecord>
  pdf: (snapshot: PhpRecord) => Promise<Buffer>
}

export function defaultSyllabusPdfDeps(prisma: PrismaService): SyllabusPdfDeps {
  return { store: createSyllabusDetailStore(prisma), draft: (syllabusId) => buildSyllabusSnapshot(syllabusId, createSnapshotSource(prisma)), pdf: snapshotPdfOn(prisma) }
}

async function shownSnapshot(syllabus: DetailSyllabus, { store, draft }: SyllabusPdfDeps): Promise<PhpRecord> {
  const latest = latestRevision(await store.revisions(syllabus.id))
  return (await frozenSnapshot(syllabus, latest, await store.signatures(syllabus.id, latest?.id), store)) ?? draft(syllabus.id)
}

export async function teacherSyllabusPdfFor(session: AppSession, syllabus: DetailSyllabus, deps: SyllabusPdfDeps): Promise<Response> {
  if (!mayView(session, syllabus)) return aborted(403)
  let snapshot: PhpRecord
  try {
    snapshot = await shownSnapshot(syllabus, deps)
  } catch (error) {
    if (error instanceof HttpFailure) return error.response
    if (error instanceof TemplateValidationError) return validationError(error.errors)
    throw error
  }
  if (!isPhpArray(snapshot.word_document)) return jsonError(404, NO_DOCUMENT)
  try {
    return pdfResponse(await deps.pdf(snapshot), "silabo.pdf")
  } catch (error) {
    console.warn("No se pudo preparar la vista previa del sílabo.", { syllabus: syllabus.id, error: error instanceof Error ? error.message : String(error) })
    return jsonError(503, PREVIEW_FAILED)
  }
}
