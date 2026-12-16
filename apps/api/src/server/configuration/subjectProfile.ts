import type { Db } from "../../prisma/db"
import type { AppSession } from "../auth/types"
import { CAREER_PROFILE_FINALIZED } from "@silabos/shared/lib/careerProfileLock"
import { ROLE_ADMINISTRATOR } from "../syllabus/policy"

const CLOSED = "cerrado"

export async function careerActive(db: Db, careerId: string): Promise<boolean> {
  const [row] = await db.$queryRaw<{ id: string }[]>`select carrera_id::text as id from carreras where carrera_activa = true and carrera_id = ${careerId}::uuid limit 1`
  return row !== undefined
}

export async function careerProfileBlock(db: Db, careerId: string): Promise<string | null> {
  const [period] = await db.$queryRaw<{ processState: string; convocationState: string | null }[]>`select proceso.estado_convocatoria_universidad as "processState",
      convocatoria.estado_convocatoria_carrera as "convocationState"
    from convocatorias_universidad proceso
    inner join periodos_academicos periodo on periodo.periodo_academico_id = proceso.periodo_academico_id
    left join convocatorias_carreras convocatoria on convocatoria.convocatoria_universidad_id = proceso.convocatoria_universidad_id and convocatoria.carrera_id = ${careerId}::uuid
    order by periodo.fecha_inicio_periodo desc, proceso.convocatoria_universidad_id desc
    limit 1`
  if (period === undefined) return null
  return period.processState === CLOSED || period.convocationState === CLOSED ? CAREER_PROFILE_FINALIZED : null
}

export async function careerProfileLockReason(session: AppSession, careerId: string, careerBlock: (careerId: string) => Promise<string | null>): Promise<string | null> {
  return session.activeRole?.role === ROLE_ADMINISTRATOR ? null : careerBlock(careerId)
}
