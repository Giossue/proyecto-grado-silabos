import { cachedPdf, PDF_CACHE_DISK, previewOwnerOf, type PdfCacheStorage } from "./pdfCache"
import { Prisma } from "../../generated/prisma/client"
import { inTransaction, type Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { epochText, fromEpoch, hasRows, iso8601 } from "../../prisma/sql"
import { phpJsonDecode, record, type PhpRecord } from "../configuration/phpValues"
import { storageWriter } from "../http/storageWriter"
import { systemNow } from "../shared/clock"
import { createLogoStore } from "../shared/logoStore"
import { notificationScope, recipientsOn, type Mail } from "../notifications/queries"
import { withAfterCommit, type AfterCommit } from "../queue/dispatch"
import { signaturesOf, signedFactsOf } from "../syllabus/syllabusDetailQueries"
import { SUBJECT_CODE, SUBJECT_NAME, SYLLABUS_EXISTS, SYLLABUS_JOINS } from "../syllabus/syllabusSql"
import { rowsOf } from "../syllabus/teacherSyllabusQueries"
import { convertDocx, convertFile, converterEnabled, converterSettings } from "./pdfConverter"
import { storedLogoSource } from "./rendererLogos"
import { type ExportJobDeps, type ExportJobStore, type ExportJobTx, type ExportRequestTx, type ExportSubject, type StoredObjectRow } from "./syllabusExport"
import { filledTemplate, renderSyllabusDocuments, WITHOUT_CONVERTER, type WordTemplateFile, type WordTemplateSource } from "./syllabusRenderer"

const epoch = (column: string) => Prisma.raw(`extract(epoch from ${column})::bigint`)

export function exportRequestTxOn(executor: Db, afterCommit: AfterCommit, dispatch: (artifactId: string) => unknown): ExportRequestTx {
  return {
    async existingArtifact(revisionId, key) {
      const [row] = await rowsOf<{ id: string; state: string; requestedBy: string }>(
        executor,
        Prisma.sql`select "exportacion_silabo_id"::text as id, "estado_exportacion" as state, "solicitado_por"::text as "requestedBy" from "exportaciones_silabo"
        where ("exportaciones_silabo"."revision_silabo_id" = ${revisionId}::uuid and "exportaciones_silabo"."clave_solicitud" = ${key}::uuid) limit 1`,
      )
      return row ?? null
    },
    async reusableArtifact(revisionId, since) {
      const [row] = await rowsOf<{ id: string; state: string; requestedBy: string }>(
        executor,
        Prisma.sql`select exportacion_silabo_id::text as id, estado_exportacion as state, solicitado_por::text as "requestedBy" from exportaciones_silabo
          where revision_silabo_id = ${revisionId}::uuid and (estado_exportacion = ${"completado"} or (estado_exportacion <> ${"fallido"} and solicitado_en > to_timestamp(${since})))
          order by (estado_exportacion = ${"completado"}) desc, solicitado_en desc limit 1`,
      )
      return row ?? null
    },
    async lockSyllabus(syllabusId) {
      return hasRows(
        rowsOf(executor, Prisma.sql`select "silabo_id" from "silabos" where ("silabos"."silabo_id" = ${syllabusId}::uuid and ${SYLLABUS_EXISTS}) limit 1 for update of "silabos"`),
      )
    },
    async lockRevision(revisionId) {
      const [row] = await rowsOf<{ syllabusId: string; number: number }>(
        executor,
        Prisma.sql`select "silabo_id"::text as "syllabusId", "numero_revision" as number from "revisiones_silabo"
        where ("revisiones_silabo"."revision_silabo_id" = ${revisionId}::uuid
          and exists (select "silabo_id" from "silabos" where ("silabos"."silabo_id" = "revisiones_silabo"."silabo_id" and ${SYLLABUS_EXISTS})))
        limit 1 for update of "revisiones_silabo"`,
      )
      return row ? { syllabusId: row.syllabusId, number: Number(row.number) } : null
    },
    async approved(revisionId) {
      return hasRows(rowsOf(executor, Prisma.sql`select aprobaciones_silabo.aprobacion_id from aprobaciones_silabo join revisiones_silabo on revisiones_silabo.revision_silabo_id = aprobaciones_silabo.revision_silabo_id join silabos on silabos.silabo_id = revisiones_silabo.silabo_id where aprobaciones_silabo.revision_silabo_id = ${revisionId}::uuid and (not revisiones_silabo.firma_docente_final or (silabos.estado_silabo = 'aprobado' and not exists (select 1 from revisiones_silabo posterior where posterior.silabo_id = revisiones_silabo.silabo_id and posterior.numero_revision > revisiones_silabo.numero_revision))) limit 1`))
    },
    async insertArtifact(row) {
      await executor.$executeRaw`insert into "exportaciones_silabo" ("exportacion_silabo_id", "revision_silabo_id", "clave_solicitud", "estado_exportacion", "solicitado_por", "solicitado_en")
        values (${row.id}::uuid, ${row.revisionId}::uuid, ${row.key}::uuid, 'pendiente', ${row.requestedBy}::uuid, ${fromEpoch(row.requestedAt)})`
    },
    dispatchExport(artifactId) {
      afterCommit(() => dispatch(artifactId))
    },
  }
}

export function exportJobTxOn(executor: Db, afterCommit: AfterCommit, now: number, mail?: Mail): ExportJobTx {
  const recipients = recipientsOn(executor)
  const setState = async (id: string, state: string) => {
    await executor.$executeRaw`update "exportaciones_silabo" set "estado_exportacion" = ${state}
      where ("exportaciones_silabo"."exportacion_silabo_id" = ${id}::uuid and "exportaciones_silabo"."estado_exportacion" is distinct from ${state})`
  }
  return {
    notifications: notificationScope(executor, afterCommit, now, mail),
    async stillApproved(id) {
      const [row] = await rowsOf<{ approved: boolean }>(
        executor,
        Prisma.sql`select silabos.estado_silabo = 'aprobado' as approved from silabos
          inner join revisiones_silabo revision on revision.silabo_id = silabos.silabo_id
          inner join exportaciones_silabo exportacion on exportacion.revision_silabo_id = revision.revision_silabo_id
          where exportacion.exportacion_silabo_id = ${id}::uuid for share of silabos`,
      )
      return row?.approved === true
    },
    async lockArtifact(id) {
      const [row] = await rowsOf<{ state: string }>(
        executor,
        Prisma.sql`select "estado_exportacion" as state from "exportaciones_silabo" where "exportaciones_silabo"."exportacion_silabo_id" = ${id}::uuid limit 1 for update`,
      )
      if (!row) return null
      const [owner] = await rowsOf<{ syllabusId: string | null; number: number }>(
        executor,
        Prisma.sql`select "silabos"."silabo_id"::text as "syllabusId", "revisiones_silabo"."numero_revision" as number from "exportaciones_silabo"
        inner join "revisiones_silabo" on "revisiones_silabo"."revision_silabo_id" = "exportaciones_silabo"."revision_silabo_id"
        left join "silabos" on ("silabos"."silabo_id" = "revisiones_silabo"."silabo_id" and ${SYLLABUS_EXISTS})
        where "exportaciones_silabo"."exportacion_silabo_id" = ${id}::uuid limit 1`,
      )
      return { state: row.state, syllabusId: owner?.syllabusId ?? "", revisionNumber: Number(owner?.number ?? 0) }
    },
    markRunning: (id) => setState(id, "en_ejecucion"),
    markFailed: (id) => setState(id, "fallido"),
    async complete(id, objectId, at) {
      await executor.$executeRaw`update "exportaciones_silabo" set "archivo_pdf_id" = ${objectId}::uuid, "estado_exportacion" = 'completado', "completado_en" = ${fromEpoch(at)}
        where "exportaciones_silabo"."exportacion_silabo_id" = ${id}::uuid`
    },
    teachersFor: (syllabusId) => recipients.teachersFor(syllabusId),
    administrators: () => recipients.administrators(),
  }
}

type ObjectRow = { id: string; name: string; mime: string; size: bigint | number; fingerprint: string }

const OBJECT = Prisma.sql`"archivo_id"::text as id, "nombre_archivo" as name, "tipo_archivo" as mime, "tamano_bytes" as size, "hash_archivo" as fingerprint`

function objectOf(row: ObjectRow): StoredObjectRow {
  return { id: row.id, name: row.name, mime: row.mime, size: Number(row.size), fingerprint: row.fingerprint.trimEnd() }
}

export function exportJobStoreOn(executor: Db): ExportJobStore {
  return {
    async subject(artifactId): Promise<ExportSubject | null> {
      const [row] = await rowsOf<{
        id: string
        requested_by: string
        requested_at: string
        revision_id: string
        number: number
        fingerprint: string
        submitted_at: string
        snapshot: string | null
        syllabus_id: string
        subject: string
        code: string
        period: string
        career: string
        parallel: string
      }>(
        executor,
        Prisma.sql`select exportacion.exportacion_silabo_id::text as id, exportacion.solicitado_por::text as requested_by,
            ${iso8601(Prisma.raw("exportacion.solicitado_en"))} as requested_at, revision.revision_silabo_id::text as revision_id,
            revision.numero_revision as number, revision.hash_contenido as fingerprint, ${epoch("revision.enviado_en")} as submitted_at,
            revision.contenido_enviado::text as snapshot, silabos.silabo_id::text as syllabus_id, ${SUBJECT_NAME} as subject, ${SUBJECT_CODE} as code,
            periodo.codigo_periodo_academico as period, carrera.codigo_carrera as career, paralelo.codigo_paralelo as parallel
          from exportaciones_silabo exportacion
            inner join revisiones_silabo revision on revision.revision_silabo_id = exportacion.revision_silabo_id
            inner join silabos on silabos.silabo_id = revision.silabo_id
            ${SYLLABUS_JOINS}
          where exportacion.exportacion_silabo_id = ${artifactId}::uuid limit 1`,
      )
      if (!row) return null
      return {
        artifactId: row.id,
        requestedBy: row.requested_by,
        requestedAt: row.requested_at,
        syllabusId: row.syllabus_id,
        subject: row.subject,
        code: row.code,
        period: row.period,
        career: row.career,
        parallel: row.parallel,
        revision: { id: row.revision_id, number: Number(row.number), fingerprint: row.fingerprint.trimEnd(), submittedAt: Number(row.submitted_at) },
        snapshot: record(phpJsonDecode(row.snapshot)),
      }
    },
    async approval(revisionId) {
      const [row] = await rowsOf<{ approver: string | null; at: string }>(
        executor,
        Prisma.sql`select "usuarios"."nombre_usuario" as approver, ${epochText(Prisma.raw('"aprobaciones_silabo"."aprobado_en"'))} as at
        from "aprobaciones_silabo" left join "usuarios" on "usuarios"."usuario_id" = "aprobaciones_silabo"."aprobado_por"
        where "aprobaciones_silabo"."revision_silabo_id" = ${revisionId}::uuid limit 1`,
      )
      return row ? { approver: row.approver ?? "", at: Number(row.at) } : null
    },
    signedFacts: (syllabusId, revision) => signedFactsOf(executor, syllabusId, revision),
    signatures: (syllabusId, revisionId) => signaturesOf(executor, syllabusId, revisionId),
    async storedObject(id) {
      const [row] = await rowsOf<ObjectRow>(executor, Prisma.sql`select ${OBJECT} from "archivos" where "archivos"."archivo_id" = ${id}::uuid limit 1`)
      return row ? objectOf(row) : null
    },
    pathTaken: (disk, relative) =>
      hasRows(rowsOf(executor, Prisma.sql`select "archivo_id" from "archivos" where ("archivos"."disco" = ${disk} and "archivos"."ruta_archivo" = ${relative}) limit 1`)),
    async createObject(row) {
      const [created] = await rowsOf<ObjectRow>(
        executor,
        Prisma.sql`insert into "archivos" ("archivo_id", "disco", "ruta_archivo", "nombre_archivo", "tipo_archivo", "tamano_bytes", "hash_archivo", "categoria", "subido_por", "almacenado_en")
        values (${row.id}::uuid, ${row.disk}, ${row.path}, ${row.name}, ${row.mime}, ${row.size}, ${row.fingerprint}, ${row.classification}, ${row.ownerId}::uuid, ${fromEpoch(row.storedAt)})
        returning ${OBJECT}`,
      )
      return objectOf(created!)
    },
  }
}

export async function writePrivateObject(disk: string, relative: string, bytes: Buffer): Promise<void> {
  await storageWriter().put(disk, relative, bytes)
}

export type TransactionRunner = <T>(work: (executor: Db) => Promise<T>) => Promise<T>

export function dbTransaction(prisma: PrismaService): TransactionRunner {
  return (work) => inTransaction(prisma, work)
}

export type WordChoice = "pinned" | "current"

type WordFile = { id: string; sha256: string; disk: string; path: string }

const WORD_FILE = Prisma.sql`archivos.archivo_id::text as id, archivos.hash_archivo as sha256, archivos.disco as disk, archivos.ruta_archivo as path`

async function wordFile(executor: Db, from: Prisma.Sql): Promise<WordFile | null> {
  const [row] = await rowsOf<WordFile>(executor, Prisma.sql`select ${WORD_FILE} ${from}`)
  return row === undefined ? null : { ...row, sha256: row.sha256.trimEnd() }
}

async function readWord(file: WordFile, sha256: string): Promise<WordTemplateFile> {
  try {
    return { bytes: await storageWriter().get(file.disk, file.path), sha256 }
  } catch (error) {
    throw new Error("No se pudo leer el documento de la plantilla.", { cause: error })
  }
}

function storedWordTemplates(executor: Db, choice: WordChoice): WordTemplateSource {
  return async (template) => {
    const pinned = await wordFile(executor, Prisma.sql`from archivos where archivo_id = ${template.id}::uuid`)
    const kept = choice === "pinned" && pinned !== null && (await storageWriter().exists(pinned.disk, pinned.path))
    const current = kept ? null : await wordFile(executor, Prisma.sql`from plantilla_silabo join archivos on archivos.archivo_id = plantilla_silabo.documento_archivo_id limit 1`)
    if (current !== null) return readWord(current, current.sha256)
    if (pinned === null) throw new Error("No se encontró el documento de la plantilla.")
    return readWord(pinned, template.sha256)
  }
}

export function snapshotPdfOn(executor: Db, storage: PdfCacheStorage = storageWriter()): (snapshot: PhpRecord, word?: WordChoice, images?: Record<string, Buffer>) => Promise<Buffer> {
  const logos = storedLogoSource(createLogoStore(executor))
  return async (snapshot, word = "pinned", images) => {
    const settings = converterSettings()
    if (!converterEnabled(settings)) throw new Error(WITHOUT_CONVERTER)
    const docx = await filledTemplate(snapshot, logos, storedWordTemplates(executor, word), images)
    return cachedPdf(docx, () => convertFile(docx, "silabo.docx", settings, undefined, "Sílabo"), storage, previewOwnerOf(snapshot.academic_context))
  }
}

export type ExportJobOptions = { now?: () => number; mail?: Mail; writeObject?: ExportJobDeps["writeObject"]; render?: ExportJobDeps["render"] }

export function exportJobDepsOn(executor: Db, transaction: TransactionRunner, options: ExportJobOptions = {}): ExportJobDeps {
  const now = options.now ?? systemNow
  const logos = storedLogoSource(createLogoStore(executor))
  const templates = storedWordTemplates(executor, "pinned")
  return {
    store: exportJobStoreOn(executor),
    transaction: (work) => withAfterCommit((afterCommit) => transaction((inner) => work(exportJobTxOn(inner, afterCommit, now(), options.mail)))),
    render:
      options.render ??
      ((input) => {
        const settings = converterSettings()
        return renderSyllabusDocuments(input, logos, converterEnabled(settings) ? (docx, generatedAt, title) => convertDocx(docx, generatedAt, settings, undefined, title) : null, templates)
      }),
    writeObject: options.writeObject ?? writePrivateObject,
    removePreviews: (folder) => storageWriter().deleteDirectory(PDF_CACHE_DISK, folder),
    now,
  }
}

export function createExportJobDeps(prisma: PrismaService): ExportJobDeps {
  return exportJobDepsOn(prisma, dbTransaction(prisma))
}
