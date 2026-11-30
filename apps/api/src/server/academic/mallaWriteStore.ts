import { Prisma } from "../../generated/prisma/client"
import { type Db, inTransactionAfterCommit } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { hasRows } from "../../prisma/sql"
import { uuid7 } from "../http/uuid7"
import type { WriteOptions } from "../notifications/queries"
import type { AfterCommit } from "../queue/afterCommit"
import { systemNow } from "../shared/clock"
import { syllabusWork } from "./careerWriteStore"
import { MALLAS_TABLE, insertColumns, updateColumns } from "./columnSql"
import type { MallaData, MallaDeps, MallaTx } from "./mallas"
import type { MallaRecord } from "./structure"

type MallaRow = { id: string; career_id: string; code: string; modality: string; cycle_count: number; state: string; subject_count: number }

function toMalla(row: MallaRow): MallaRecord {
  return {
    id: row.id,
    careerId: row.career_id,
    code: row.code,
    modality: row.modality,
    cycleCount: Number(row.cycle_count),
    state: row.state,
    subjectCount: Number(row.subject_count),
  }
}

/** Inserts a malla; shared by malla creation and by career creation (its first, vigente malla). */
export async function insertMalla(db: Db, careerId: string, data: MallaData): Promise<string> {
  const id = uuid7()
  await db.$executeRaw(
    insertColumns(MALLAS_TABLE, {
      malla_id: Prisma.sql`${id}::uuid`,
      carrera_id: Prisma.sql`${careerId}::uuid`,
      codigo_malla: data.code,
      numero_ciclos: data.cycleCount,
      modalidad_malla: data.modality,
      estado_malla: data.state,
    }),
  )
  return id
}

export function mallaTx(db: Db, afterCommit: AfterCommit, now: number, options: WriteOptions): MallaTx {
  const syllabi = syllabusWork(db, afterCommit, now, options)
  return {
    guard: (confirmed, careerId, change) => syllabi.notice.guard(confirmed, careerId, change),
    async sync(confirmed, careerId) {
      await syllabi.work.sync(confirmed, careerId)
    },
    async lockMalla(careerId, mallaId) {
      const [row] = await db.$queryRaw<MallaRow[]>`select mallas.malla_id::text as id, mallas.carrera_id::text as career_id, mallas.codigo_malla as code, mallas.modalidad_malla as modality,
          mallas.numero_ciclos as cycle_count, mallas.estado_malla as state,
          (select count(*)::int from asignaturas where asignaturas.malla_id = mallas.malla_id) as subject_count
        from mallas where mallas.malla_id = ${mallaId}::uuid and mallas.carrera_id = ${careerId}::uuid limit 1 for update of mallas`
      return row ? toMalla(row) : null
    },
    insertMalla: (careerId, data) => insertMalla(db, careerId, data),
    async updateMalla(mallaId, columns) {
      await db.$executeRaw(updateColumns(MALLAS_TABLE, columns, Prisma.sql`"mallas"."malla_id" = ${mallaId}::uuid`))
    },
    hasOpenPeriodSyllabi: (mallaId) =>
      hasRows(
        db.$queryRaw<unknown[]>`select silabos.silabo_id from silabos
          inner join paralelos on paralelos.paralelo_id = silabos.paralelo_id
          inner join asignaturas on asignaturas.asignatura_id = paralelos.asignatura_id
          inner join convocatorias_carreras on convocatorias_carreras.convocatoria_carrera_id = silabos.convocatoria_carrera_id
          inner join convocatorias_universidad on convocatorias_universidad.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id
          where asignaturas.malla_id = ${mallaId}::uuid
            and convocatorias_carreras.estado_convocatoria_carrera <> ${"cerrado"}
            and convocatorias_universidad.estado_convocatoria_universidad <> ${"cerrado"}
          limit 1`,
      ),
  }
}

export function createMallaDeps(prisma: PrismaService, mallas: MallaDeps["mallas"], options: WriteOptions = {}): Omit<MallaDeps, "bridge"> {
  const now = options.now ?? systemNow
  return {
    careerActive: (careerId) =>
      hasRows(prisma.$queryRaw<unknown[]>`select carreras.carrera_id from carreras where carreras.carrera_id = ${careerId}::uuid and carreras.carrera_activa = true limit 1`),
    mallas,
    mallaCodeTaken: (careerId, code, except) =>
      hasRows(
        prisma.$queryRaw<unknown[]>`select mallas.malla_id from mallas where mallas.carrera_id = ${careerId}::uuid and lower(mallas.codigo_malla) = lower(${code})
          ${except === null ? Prisma.empty : Prisma.sql`and mallas.malla_id <> ${except}::uuid`} limit 1`,
      ),
    transaction: (work) => inTransactionAfterCommit(prisma, (tx, afterCommit) => work(mallaTx(tx, afterCommit, now(), options))),
  }
}
