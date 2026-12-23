import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { epochText, iso8601 } from "../../prisma/sql"
import { LIBRARY_FROM, OUTCOME_SQL, RESPONSIBLE_SQL, STATE_SQL } from "../library/reviewQueries"
import { teacherNamesOf } from "./coordinationReviewQueries"
import type { ReviewDetailStore } from "./reviewDetails"
import { historyOf, reviewCommentsOf, revisionSnapshotOf, signaturesOf, signedFactsOf, syllabusDetailStoreOn } from "./syllabusDetailQueries"
import { rowsOf } from "./teacherSyllabusQueries"

const REVISION_EXISTS = Prisma.sql`exists (select 1 from silabos silabo_revision where silabo_revision.silabo_id = revisiones_silabo.silabo_id
  and exists (select 1 from convocatorias_carreras convocatoria_revision where convocatoria_revision.convocatoria_carrera_id = silabo_revision.convocatoria_carrera_id
    and exists (select 1 from convocatorias_universidad proceso_revision where proceso_revision.convocatoria_universidad_id = convocatoria_revision.convocatoria_universidad_id)))`

export function reviewDetailStoreOn(executor: Db): ReviewDetailStore {
  const syllabi = syllabusDetailStoreOn(executor)
  return {
    async revision(id) {
      const [row] = await rowsOf<{ id: string; syllabusId: string; number: number; submittedAt: string; submittedBy: string | null; fingerprint: string; finalTeacherSignature: boolean }>(
        executor,
        Prisma.sql`select "revisiones_silabo"."revision_silabo_id"::text as id, "revisiones_silabo"."silabo_id"::text as "syllabusId", "revisiones_silabo"."numero_revision" as number,
          ${epochText(Prisma.raw('"revisiones_silabo"."enviado_en"'))} as "submittedAt", "usuarios"."nombre_usuario" as "submittedBy", "revisiones_silabo"."hash_contenido" as fingerprint, "revisiones_silabo"."firma_docente_final" as "finalTeacherSignature"
        from "revisiones_silabo" left join "usuarios" on "usuarios"."usuario_id" = "revisiones_silabo"."enviado_por"
        where ("revisiones_silabo"."revision_silabo_id" = ${id}::uuid and ${REVISION_EXISTS}) limit 1`,
      )
      return row ? { ...row, number: Number(row.number), submittedAt: Number(row.submittedAt), submittedBy: row.submittedBy as string } : null
    },
    syllabus: (id, userId) => syllabi.syllabus(id, userId),
    teachers: async (id) => (await teacherNamesOf(executor, [id])).get(id) ?? [],
    history: (syllabusId) => historyOf(executor, syllabusId),
    snapshot: (revisionId) => revisionSnapshotOf(executor, revisionId),
    signatures: (syllabusId, revisionId) => signaturesOf(executor, syllabusId, revisionId),
    signedFacts: (syllabusId, revision) => signedFactsOf(executor, syllabusId, revision),
    async librarySubmission(revisionId) {
      const [row] = await rowsOf<{ sent_at: string; sent_by: string; verified_at: string | null; verified_by: string | null; state: string; outcome: string | null; responsible_id: string | null }>(
        executor,
        Prisma.sql`select extract(epoch from revision.enviado_en)::bigint as sent_at, remitente.nombre_usuario as sent_by,
            ${iso8601(Prisma.raw("envios_biblioteca.verificado_en"))} as verified_at, verificador.nombre_usuario as verified_by,
            ${STATE_SQL} as state, ${OUTCOME_SQL} as outcome, (${RESPONSIBLE_SQL})::text as responsible_id
          ${LIBRARY_FROM}
            left join usuarios remitente on remitente.usuario_id = revision.enviado_por
            left join usuarios verificador on verificador.usuario_id = envios_biblioteca.verificado_por
          where envios_biblioteca.revision_silabo_id = ${revisionId}::uuid limit 1`,
      )
      return row
        ? { sentAt: Number(row.sent_at), sentBy: row.sent_by, verifiedAt: row.verified_at, verifiedBy: row.verified_by, state: row.state, outcome: row.outcome, responsibleId: row.responsible_id }
        : null
    },
    async userName(id) {
      const [row] = await rowsOf<{ name: string }>(executor, Prisma.sql`select "nombre_usuario" as name from "usuarios" where "usuarios"."usuario_id" = ${id}::uuid limit 1`)
      return row?.name ?? null
    },
    comments: (syllabusId, stage) => reviewCommentsOf(executor, syllabusId, stage),
  }
}

export function createReviewDetailStore(prisma: PrismaService): ReviewDetailStore {
  return reviewDetailStoreOn(prisma)
}
