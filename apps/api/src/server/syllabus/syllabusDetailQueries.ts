import { storedComments } from "./reviewComments"
import { Prisma } from "../../generated/prisma/client"
import type { PrismaService } from "../../prisma/prisma.service"
import { epochText, iso8601, isoText, jsonText } from "../../prisma/sql"
import { phpJsonDecode } from "../configuration/phpValues"
import { optionBankForSyllabus } from "../academic/optionBankStore"
import { teacherNamesOf } from "./coordinationReviewQueries"
import { identificationSource, syllabusFacts } from "./draftFieldStore"
import type { HistoryEntry } from "./reviewTimeline"
import { SIGNATURE_ORDER, type SignatureRecord } from "./snapshotDocuments"
import type { DetailRevision, DetailSyllabus, ReviewComment, SyllabusDetailStore } from "./syllabusDetail"
import { currentTeacherSql, PARALLEL_CODE, SYLLABUS_DETAIL_COLUMNS, SYLLABUS_EXISTS, SYLLABUS_JOINS } from "./syllabusSql"
import { answeredDocuments, answersTxOn } from "./teacherAnswersStore"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

const NUMERIC = /^[ \t\n\r\v\f]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?[ \t\n\r\v\f]*$/

export function phpCompareStrings(left: string, right: string): number {
  if (NUMERIC.test(left) && NUMERIC.test(right)) return Math.sign(Number(left) - Number(right))
  return left < right ? -1 : left > right ? 1 : 0
}

const epoch = (column: string) => Prisma.raw(`extract(epoch from ${column})::bigint`)

export async function signaturesOf(executor: Executor, syllabusId: string, revisionId?: string): Promise<SignatureRecord[]> {
  const rows = await rowsOf<{ code: string; role: string; name: string | null; signedAt: string; certificateName: string; serial: string; issuer: string; revisionNumber: number; revisionId: string }>(
    executor,
    Prisma.sql`select firmas_silabo.codigo_verificacion as code, firmas_silabo.firmado_como as role, usuarios.nombre_usuario as name, ${epochText(Prisma.raw("firmas_silabo.firmado_en"))} as "signedAt",
        firmas_silabo.nombre_en_certificado as "certificateName", firmas_silabo.numero_certificado as serial, firmas_silabo.entidad_emisora as issuer,
        firmada.numero_revision as "revisionNumber", firmada.revision_silabo_id::text as "revisionId"
      from firmas_silabo join revisiones_silabo firmada on firmada.revision_silabo_id = firmas_silabo.revision_silabo_id
        left join usuarios on usuarios.usuario_id = firmas_silabo.usuario_id
      where firmas_silabo.silabo_id = ${syllabusId}::uuid
        and (${revisionId ?? null}::uuid is null or firmas_silabo.revision_silabo_id = ${revisionId ?? null}::uuid or
          (firmas_silabo.firmado_como = 'biblioteca' and exists (
            select 1 from envios_biblioteca envio where envio.revision_silabo_id = ${revisionId ?? null}::uuid and envio.verificacion_heredada
              and (envio.verificacion_origen_id = firmas_silabo.revision_silabo_id or
                (envio.verificacion_origen_id is null and envio.verificado_por = firmas_silabo.usuario_id and envio.verificado_en = firmas_silabo.firmado_en))
          )))`,
  )
  const rank = (role: string) => Math.max(SIGNATURE_ORDER.indexOf(role), 0)
  return rows
    .map(({ revisionId: signedRevision, revisionNumber, ...row }) => ({ ...row, name: row.name as string, signedAt: Number(row.signedAt), ...(revisionId && signedRevision !== revisionId ? { revisionNumber: Number(revisionNumber) } : {}) }))
    .sort((left, right) => rank(left.role) - rank(right.role))
}

export async function reviewCommentsOf(executor: Executor, syllabusId: string, stage: string | null): Promise<ReviewComment[]> {
  const rows = await rowsOf<{ stage: string; comment: string; commented_at: string; commented_by: string | null; revision_number: number; field_comments: string | null }>(
    executor,
    Prisma.sql`select coalesce(revisiones_silabo.correccion_etapa, '') as stage, coalesce(revisiones_silabo.correccion_justificacion, '') as comment,
        revisiones_silabo.correccion_comentarios::text as field_comments,
        ${isoText(Prisma.raw("revisiones_silabo.correccion_solicitada_en"))} as commented_at, usuarios.nombre_usuario as commented_by,
        revisiones_silabo.numero_revision as revision_number
      from revisiones_silabo left join usuarios on usuarios.usuario_id = revisiones_silabo.correccion_solicitada_por
      where revisiones_silabo.silabo_id = ${syllabusId}::uuid and revisiones_silabo.correccion_solicitada_en is not null
        ${stage === null ? Prisma.empty : Prisma.sql`and revisiones_silabo.correccion_etapa = ${stage}`}
      order by revisiones_silabo.correccion_solicitada_en desc`,
  )
  return rows.map(({ field_comments, ...row }) => {
    const anchored = storedComments(field_comments)
    return { ...row, commented_by: row.commented_by as string, revision_number: Number(row.revision_number), ...(anchored.length > 0 ? { field_comments: anchored } : {}) }
  })
}

type RevisionRow = {
  id: string
  number: number
  submitted_at: bigint
  submitted_by: string
  approved_at: bigint | null
  approver: string | null
  verified: boolean
  version_origin: number
  correction: boolean
  fingerprint: string
  final_teacher_signature: boolean
}

export async function revisionsOf(executor: Executor, syllabusId: string): Promise<DetailRevision[]> {
  const rows = await rowsOf<RevisionRow>(
    executor,
    Prisma.sql`select revisiones_silabo.revision_silabo_id::text as id, revisiones_silabo.numero_revision as number, ${epoch("revisiones_silabo.enviado_en")} as submitted_at,
        remitente.nombre_usuario as submitted_by, ${epoch("aprobacion.aprobado_en")} as approved_at, aprobador.nombre_usuario as approver,
        exists (select 1 from envios_biblioteca where envios_biblioteca.revision_silabo_id = revisiones_silabo.revision_silabo_id and envios_biblioteca.verificado_en is not null) as verified,
        revisiones_silabo.version_borrador as version_origin, revisiones_silabo.correccion_solicitada_en is not null as correction,
        revisiones_silabo.hash_contenido as fingerprint, revisiones_silabo.firma_docente_final as final_teacher_signature
      from revisiones_silabo
        left join usuarios remitente on remitente.usuario_id = revisiones_silabo.enviado_por
        left join lateral (select aprobaciones_silabo.aprobado_en, aprobaciones_silabo.aprobado_por from aprobaciones_silabo
          where aprobaciones_silabo.revision_silabo_id = revisiones_silabo.revision_silabo_id limit 1) aprobacion on true
        left join usuarios aprobador on aprobador.usuario_id = aprobacion.aprobado_por
      where revisiones_silabo.silabo_id = ${syllabusId}::uuid order by revisiones_silabo.numero_revision`,
  )
  return rows.map((row) => ({
    id: row.id,
    number: Number(row.number),
    submittedAt: Number(row.submitted_at),
    submittedBy: row.submitted_by,
    approval: row.approved_at === null ? null : { approver: row.approver ?? "", at: Number(row.approved_at) },
    verified: row.verified,
    versionOrigin: Number(row.version_origin),
    correctionRequested: row.correction,
    fingerprint: row.fingerprint,
    finalTeacherSignature: row.final_teacher_signature,
  }))
}

type HistoryRow = {
  id: string
  number: number
  submitted_at: string
  submitted_by: string
  reviewed_at: string | null
  reviewer_id: string | null
  reviewer: string | null
  approved_at: string | null
  approver_id: string | null
  approver: string | null
  has_submission: boolean
  verified_at: string | null
  verifier: string | null
  inherited: boolean | null
  correction_stage: string | null
  correction_at: string | null
  correction_by: string | null
  justification: string | null
  teacher_signed_at: string | null
  teacher_signer: string | null
}

export async function historyOf(executor: Executor, syllabusId: string): Promise<HistoryEntry[]> {
  const rows = await rowsOf<HistoryRow>(
    executor,
    Prisma.sql`select revisiones_silabo.revision_silabo_id::text as id, revisiones_silabo.numero_revision as number,
        ${iso8601(Prisma.raw("revisiones_silabo.enviado_en"))} as submitted_at, remitente.nombre_usuario as submitted_by,
        ${iso8601(Prisma.raw("aprobacion.aprobado_en"))} as reviewed_at, aprobacion.aprobado_por::text as reviewer_id, aprobador.nombre_usuario as reviewer,
        ${iso8601(Prisma.raw("aprobacion.aprobado_en"))} as approved_at, aprobacion.aprobado_por::text as approver_id, aprobador.nombre_usuario as approver,
        envio.envio_biblioteca_id is not null as has_submission, ${iso8601(Prisma.raw("envio.verificado_en"))} as verified_at, verificador.nombre_usuario as verifier,
        envio.verificacion_heredada as inherited, revisiones_silabo.correccion_etapa as correction_stage,
        ${iso8601(Prisma.raw("revisiones_silabo.correccion_solicitada_en"))} as correction_at, solicitante.nombre_usuario as correction_by,
        revisiones_silabo.correccion_justificacion as justification,
        ${iso8601(Prisma.raw("firma_final.firmado_en"))} as teacher_signed_at, firmante.nombre_usuario as teacher_signer
      from revisiones_silabo
        left join usuarios remitente on remitente.usuario_id = revisiones_silabo.enviado_por
        left join lateral (select * from aprobaciones_silabo where aprobaciones_silabo.revision_silabo_id = revisiones_silabo.revision_silabo_id limit 1) aprobacion on true
        left join usuarios aprobador on aprobador.usuario_id = aprobacion.aprobado_por
        left join lateral (select * from envios_biblioteca where envios_biblioteca.revision_silabo_id = revisiones_silabo.revision_silabo_id limit 1) envio on true
        left join usuarios verificador on verificador.usuario_id = envio.verificado_por
        left join usuarios solicitante on solicitante.usuario_id = revisiones_silabo.correccion_solicitada_por
        left join lateral (select * from firmas_silabo where firmas_silabo.revision_silabo_id = revisiones_silabo.revision_silabo_id
          and firmas_silabo.firmado_como = 'docente' and revisiones_silabo.firma_docente_final limit 1) firma_final on true
        left join usuarios firmante on firmante.usuario_id = firma_final.usuario_id
      where revisiones_silabo.silabo_id = ${syllabusId}::uuid order by revisiones_silabo.numero_revision`,
  )
  return rows.map(
    (row): HistoryEntry => ({
      id: row.id,
      number: Number(row.number),
      submittedAt: row.submitted_at,
      submittedBy: row.submitted_by,
      coordination: row.reviewed_at === null ? null : { at: row.reviewed_at, reviewerId: row.reviewer_id ?? "", reviewer: row.reviewer ?? "" },
      approval: row.approved_at === null ? null : { at: row.approved_at, approverId: row.approver_id ?? "", approver: row.approver ?? "" },
      library: row.has_submission ? { verifiedAt: row.verified_at, verifier: row.verifier, inherited: row.inherited === true } : null,
      correction: row.correction_at === null ? null : { stage: row.correction_stage ?? "", at: row.correction_at, by: row.correction_by, justification: row.justification },
      teacherSignature: row.teacher_signed_at === null ? null : { at: row.teacher_signed_at, by: row.teacher_signer },
    }),
  )
}

export async function revisionSnapshotOf(executor: Executor, revisionId: string): Promise<unknown> {
  const [row] = await rowsOf<{ snapshot: string | null }>(
    executor,
    Prisma.sql`select ${jsonText(Prisma.raw("revisiones_silabo.contenido_enviado"))} as snapshot from revisiones_silabo
      where revisiones_silabo.revision_silabo_id = ${revisionId}::uuid limit 1`,
  )
  return phpJsonDecode(row?.snapshot ?? null)
}

export async function signedFactsOf(executor: Executor, syllabusId: string, revision: Pick<DetailRevision, "id" | "number">) {
  const [coordination] = await rowsOf<{ reviewer: string | null; at: string; review_date: string | null }>(
    executor,
    Prisma.sql`select usuarios.nombre_usuario as reviewer, ${epochText(Prisma.raw("aprobaciones_silabo.aprobado_en"))} as at,
        to_char(aprobaciones_silabo.fecha_revision, 'YYYY-MM-DD') as review_date
      from aprobaciones_silabo
        inner join revisiones_silabo on revisiones_silabo.revision_silabo_id = aprobaciones_silabo.revision_silabo_id
        left join usuarios on usuarios.usuario_id = aprobaciones_silabo.aprobado_por
      where revisiones_silabo.silabo_id = ${syllabusId}::uuid and revisiones_silabo.numero_revision <= ${revision.number}
      order by aprobaciones_silabo.aprobado_en desc limit 1`,
  )
  const [verification] = await rowsOf<{ verifier: string | null; at: string; verified_on: string | null }>(
    executor,
    Prisma.sql`select usuarios.nombre_usuario as verifier, ${epochText(Prisma.raw("envios_biblioteca.verificado_en"))} as at,
        to_char(envios_biblioteca.fecha_verificacion, 'YYYY-MM-DD') as verified_on
      from envios_biblioteca left join usuarios on usuarios.usuario_id = envios_biblioteca.verificado_por
      where envios_biblioteca.revision_silabo_id = ${revision.id}::uuid and envios_biblioteca.verificado_en is not null limit 1`,
  )
  const [delivery] = await rowsOf<{ delivered_on: string | null }>(
    executor,
    Prisma.sql`select to_char(firmas_silabo.fecha_firma, 'YYYY-MM-DD') as delivered_on from firmas_silabo
      where firmas_silabo.revision_silabo_id = ${revision.id}::uuid and firmas_silabo.firmado_como = 'docente' and firmas_silabo.fecha_firma is not null limit 1`,
  )
  return {
    delivery: delivery ? { date: delivery.delivered_on } : null,
    coordination: coordination ? { reviewer: coordination.reviewer as string, at: Number(coordination.at), reviewDate: coordination.review_date ?? null } : null,
    verification: verification ? { verifier: verification.verifier as string, at: Number(verification.at), date: verification.verified_on ?? null } : null,
  }
}

type DetailRow = { visible_status: string; period_starts_on?: string | null; period_ends_on?: string | null; version: number; context: string | null; convocation_id: string; subject: string; code: string; parallel: string; career: string; period: string; started_at: string | null; saved_at: string | null }

export function syllabusDetailStoreOn(executor: Executor): SyllabusDetailStore {
  return {
    async syllabus(id, userId) {
      const facts = await syllabusFacts(executor, id, userId)
      if (facts === null) return null
      const [row] = await rowsOf<DetailRow>(
        executor,
        Prisma.sql`select ${SYLLABUS_DETAIL_COLUMNS}, silabos.version_borrador as version, silabos.datos_academicos_silabo::text as context
          from silabos ${SYLLABUS_JOINS} where silabos.silabo_id = ${facts.id}::uuid limit 1`,
      )
      if (!row) return null
      const syllabus: DetailSyllabus = {
        ...facts,
        convocationId: row.convocation_id,
        visibleStatus: row.visible_status,
        subject: row.subject,
        code: row.code,
        parallel: row.parallel,
        career: row.career,
        period: row.period,
        periodStartsOn: row.period_starts_on ?? undefined,
        periodEndsOn: row.period_ends_on ?? undefined,
        startedAt: row.started_at,
        savedAt: row.saved_at,
        version: Number(row.version),
        context: phpJsonDecode(row.context ?? "null"),
      }
      return syllabus
    },
    teachers: async (id) => (await teacherNamesOf(executor, [id])).get(id) ?? [],
    values: (id) => answeredDocuments(answersTxOn(executor), id),
    revisions: (id) => revisionsOf(executor, id),
    history: (id) => historyOf(executor, id),
    revisionSnapshot: (revisionId) => revisionSnapshotOf(executor, revisionId),
    signedFacts: (syllabusId, revision) => signedFactsOf(executor, syllabusId, revision),
    reviewComments: (id, stage) => reviewCommentsOf(executor, id, stage),
    signatures: (id, revisionId) => signaturesOf(executor, id, revisionId),
    async copySources(syllabus, userId) {
      const rows = await rowsOf<{ id: string; parallel: string; state: string }>(
        executor,
        Prisma.sql`select silabos.silabo_id as id, ${PARALLEL_CODE} as parallel, silabos.estado_silabo as state
          from silabos inner join paralelos paralelo on paralelo.paralelo_id = silabos.paralelo_id
          where silabos.convocatoria_carrera_id = ${syllabus.convocationId}::uuid and silabos.silabo_id <> ${syllabus.id}::uuid
            and silabos.respuestas_silabo <> '{}'::jsonb and paralelo.asignatura_id = ${syllabus.subjectId}::uuid
            and ${currentTeacherSql(userId)} and ${SYLLABUS_EXISTS}`,
      )
      return rows.sort((left, right) => phpCompareStrings(left.parallel, right.parallel))
    },
    identification: (id) => identificationSource(executor, id),
    optionBank: (syllabusId) => optionBankForSyllabus(executor, syllabusId),
  }
}

export function createSyllabusDetailStore(prisma: PrismaService): SyllabusDetailStore {
  return syllabusDetailStoreOn(prisma)
}
