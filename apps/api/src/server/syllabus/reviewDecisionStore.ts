import { Prisma } from "../../generated/prisma/client"
import { inTransaction, type Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { fromEpoch, institutionDateSql } from "../../prisma/sql"
import { systemNow } from "../shared/clock"
import { notificationScope, recipientsOn, type Mail, type WriteOptions } from "../notifications/queries"
import { withAfterCommit, type AfterCommit } from "../queue/dispatch"
import type { ReviewDecisionDeps, ReviewDecisionTx } from "./reviewDecisions"
import type { Reviewer } from "./policy"
import { reviewDetailStoreOn } from "./reviewDetailQueries"
import { InProgressWork } from "./inProgressWork"
import { rowsOf } from "./teacherSyllabusQueries"
import { createTemplateStore } from "../shared/templateStore"
import { templateFields } from "../configuration/templatePresentation"
import { reviewStage } from "@silabos/shared/lib/reviewStages"

const CLOSED = "El proceso de sílabos está cerrado: la revisión queda solo para consulta y no admite decisiones."
const SYLLABUS_ALIVE = Prisma.sql`exists (select 1 from convocatorias_carreras vivo where vivo.convocatoria_carrera_id = silabos.convocatoria_carrera_id
  and exists (select 1 from convocatorias_universidad vivo_proceso where vivo_proceso.convocatoria_universidad_id = vivo.convocatoria_universidad_id))`
const REVISION_ALIVE = Prisma.sql`exists (select 1 from silabos where silabos.silabo_id = revisiones_silabo.silabo_id and ${SYLLABUS_ALIVE})`

const ROLE_REMOVED = "Su rol ya no está activo. Vuelva a ingresar."

async function stillReviewer(executor: Db, reviewer: NonNullable<Reviewer>): Promise<boolean> {
  const rows = await rowsOf<{ id: string }>(
    executor,
    Prisma.sql`select asignacion.asignacion_rol_id::text as id from asignaciones_rol asignacion inner join usuarios on usuarios.usuario_id = asignacion.usuario_id
      where asignacion.asignacion_rol_id = ${reviewer.id}::uuid and asignacion.asignacion_rol_activa and usuarios.usuario_activo`,
  )
  return rows.length > 0
}

export async function lockedDecisionBlock(executor: Db, syllabusId: string, lock = true): Promise<string | null> {
  const [convocation] = await rowsOf<{ id: string; process_id: string }>(
    executor,
    Prisma.sql`select convocatoria.convocatoria_carrera_id::text as id, convocatoria.convocatoria_universidad_id::text as process_id
      from silabos inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabos.convocatoria_carrera_id
      where silabos.silabo_id = ${syllabusId}::uuid
        and exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id)
      limit 1`,
  )
  if (!convocation) return CLOSED
  if (lock) {
    await executor.$queryRaw`select convocatoria_universidad_id from convocatorias_universidad where convocatoria_universidad_id = ${convocation.process_id}::uuid limit 1 for share`
  }
  const [state] = await rowsOf<{ state: string; process_state: string }>(
    executor,
    Prisma.sql`select convocatoria.estado_convocatoria_carrera as state,
        (select proceso.estado_convocatoria_universidad from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id) as process_state
      from convocatorias_carreras convocatoria where convocatoria.convocatoria_carrera_id = ${convocation.id}::uuid
        and exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id)
      limit 1 ${lock ? Prisma.sql`for share of convocatoria` : Prisma.empty}`,
  )
  if (state?.state !== "en_curso") return CLOSED
  if (state.process_state === "pausado") return "Administración pausó el proceso de sílabos: las revisiones se retoman cuando se reanude."
  return null
}

export function reviewDecisionTx(executor: Db, afterCommit: AfterCommit, now: number, mail?: Mail): ReviewDecisionTx {
  const recipients = recipientsOn(executor)
  const notifications = notificationScope(executor, afterCommit, now, mail)
  const work = new InProgressWork(executor, afterCommit, notifications)
  return {
    notifications,
    teachersFor: (syllabusId) => recipients.teachersFor(syllabusId),
    lockedDecisionBlock: async (syllabusId, reviewer) => (await lockedDecisionBlock(executor, syllabusId)) ?? (reviewer && !(await stillReviewer(executor, reviewer)) ? ROLE_REMOVED : null),
    decisionBlock: (syllabusId) => lockedDecisionBlock(executor, syllabusId, false),
    async dueOn(syllabusId) {
      const [row] = await rowsOf<{ due_on: string }>(
        executor,
        Prisma.sql`select ${institutionDateSql(Prisma.raw("proceso.fecha_entrega"))} as due_on
          from silabos inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabos.convocatoria_carrera_id
            inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
          where silabos.silabo_id = ${syllabusId}::uuid limit 1`,
      )
      return row?.due_on ?? null
    },
    async returnToDraft(syllabusId) {
      await work.returnSyllabusToDraft(syllabusId)
    },
    async lockSyllabus(id) {
      const [row] = await rowsOf<{ id: string; state: string; version: number; convocationId: string; parallelId: string }>(
        executor,
        Prisma.sql`select "silabo_id"::text as id, "estado_silabo" as state, "version_borrador" as version, "convocatoria_carrera_id"::text as "convocationId", "paralelo_id"::text as "parallelId"
        from "silabos" where ("silabos"."silabo_id" = ${id}::uuid and ${SYLLABUS_ALIVE}) limit 1 for update of "silabos"`,
      )
      return row ? { id: row.id, state: row.state, version: Number(row.version), convocationId: row.convocationId, parallelId: row.parallelId } : null
    },
    async latestRevisionId(syllabusId) {
      const [row] = await rowsOf<{ id: string }>(
        executor,
        Prisma.sql`select "revision_silabo_id"::text as id from "revisiones_silabo"
        where ("revisiones_silabo"."silabo_id" = ${syllabusId}::uuid and ${REVISION_ALIVE}) order by "revisiones_silabo"."numero_revision" desc limit 1`,
      )
      return row?.id ?? null
    },
    async lockRevision(id) {
      const [row] = await rowsOf<{ id: string; number: number; requested: boolean }>(
        executor,
        Prisma.sql`select "revision_silabo_id"::text as id, "numero_revision" as number, "correccion_solicitada_en" is not null as requested
        from "revisiones_silabo" where ("revisiones_silabo"."revision_silabo_id" = ${id}::uuid and ${REVISION_ALIVE}) limit 1 for update of "revisiones_silabo"`,
      )
      return row ? { id: row.id, number: Number(row.number), correctionRequested: Boolean(row.requested) } : null
    },
    async revisionStage(id) {
      const [row] = await rowsOf<{ approved: boolean; verified: boolean; final: boolean }>(
        executor,
        Prisma.sql`select exists (select 1 from aprobaciones_silabo where revision_silabo_id = ${id}::uuid) as approved,
          exists (select 1 from envios_biblioteca where revision_silabo_id = ${id}::uuid and verificado_en is not null) as verified,
          coalesce((select firma_docente_final from revisiones_silabo where revision_silabo_id = ${id}::uuid), true) as final`,
      )
      return reviewStage({ approved: row.approved === true, verified: row.verified === true, finalTeacherSignature: row.final !== false })
    },
    async requestCorrection(revisionId, justification, stage, actorId, at, comments) {
      await executor.$executeRaw`update "revisiones_silabo" set "correccion_justificacion" = ${justification}, "correccion_etapa" = ${stage},
        "correccion_solicitada_por" = ${actorId}::uuid, "correccion_solicitada_en" = ${fromEpoch(at)},
        "correccion_comentarios" = ${comments && comments.length > 0 ? JSON.stringify(comments) : null}::jsonb
        where "revisiones_silabo"."revision_silabo_id" = ${revisionId}::uuid`
    },
    async markCorrectionRequested(syllabusId, version, at) {
      await executor.$executeRaw`update "silabos" set "estado_silabo" = 'correccion_solicitada', "version_borrador" = ${version}, "guardado_en" = ${fromEpoch(at)}
        where "silabos"."silabo_id" = ${syllabusId}::uuid`
    },
  }
}

export async function teacherEditableKeys(executor: Db): Promise<ReadonlySet<string>> {
  const template = await createTemplateStore(executor).template()
  return new Set(template === null ? [] : templateFields(template).map((field) => field.key))
}

export type TransactionRunner = <T>(work: (executor: Db) => Promise<T>) => Promise<T>

export function dbTransaction(prisma: PrismaService): TransactionRunner {
  return (work) => inTransaction(prisma, work)
}

export function reviewDecisionDepsOn(executor: Db, transaction: TransactionRunner, options: WriteOptions = {}): Omit<ReviewDecisionDeps, "bridge"> {
  const now = options.now ?? systemNow
  return {
    store: reviewDetailStoreOn(executor),
    editableFields: () => teacherEditableKeys(executor),
    now,
    transaction: (work) => withAfterCommit((afterCommit) => transaction((inner) => work(reviewDecisionTx(inner, afterCommit, now(), options.mail)))),
  }
}

export function createReviewDecisionDeps(prisma: PrismaService): Omit<ReviewDecisionDeps, "bridge"> {
  return reviewDecisionDepsOn(prisma, dbTransaction(prisma))
}
