import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { NOT_ALLOWED, TEACHER_NOT_ALLOWED } from "./assistantShared"

export type SessionSubject = { syllabusId: string }
export type SyllabusEnding = { state: "reiniciado" | "eliminado"; reason: string }

type Writer = Pick<Db, "$executeRaw">

export function openSessionSql(userId: string, subject: SessionSubject): Prisma.Sql {
  return Prisma.sql`with sesion as (
    insert into sesiones_ia (sesion_ia_id, usuario_id, silabo_id) values (gen_random_uuid(), ${userId}::uuid, ${subject.syllabusId}::uuid)
    on conflict (usuario_id, silabo_id) where cerrada_en is null do update set usuario_id = excluded.usuario_id
    returning sesion_ia_id)`
}

export const SYLLABUS_SUBJECT = `select silabo.silabo_id, silabo.paralelo_id, silabo.convocatoria_carrera_id,
    case when jsonb_typeof(silabo.datos_academicos_silabo #> '{subject,name}') = 'string'
      then silabo.datos_academicos_silabo #>> '{subject,name}' else asignatura.nombre_asignatura end as asignatura,
    asignatura.codigo_asignatura as codigo, paralelo.codigo_paralelo as paralelo, carrera.carrera_id, carrera.nombre_carrera as carrera,
    periodo.periodo_academico_id, periodo.codigo_periodo_academico as periodo,
    'cerrado' in (convocatoria.estado_convocatoria_carrera, proceso.estado_convocatoria_universidad) as proceso_cerrado
  from silabos silabo
    inner join paralelos paralelo on paralelo.paralelo_id = silabo.paralelo_id
    inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
    inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabo.convocatoria_carrera_id
    inner join carreras carrera on carrera.carrera_id = convocatoria.carrera_id
    inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
    inner join periodos_academicos periodo on periodo.periodo_academico_id = proceso.periodo_academico_id`

export const PAST_SYLLABUS_SUBJECT = `select silabo_id, paralelo_id, convocatoria_carrera_id, asignatura, codigo, paralelo, carrera_id, carrera, periodo_academico_id, periodo, false as proceso_cerrado
  from jsonb_to_record(sesion.silabo_anterior) as anterior(silabo_id uuid, paralelo_id uuid, convocatoria_carrera_id uuid,
    asignatura text, codigo text, paralelo text, carrera_id uuid, carrera text, periodo_academico_id uuid, periodo text)
  where sesion.silabo_anterior is not null`

export async function keepChatsOf(db: Writer, syllabi: Prisma.Sql, { state, reason }: SyllabusEnding): Promise<void> {
  await db.$executeRaw(Prisma.sql`update mensajes_ia mensaje set estado = 'fallido', codigo_error = ${NOT_ALLOWED}, completado_en = now(),
      contenido_mensaje = (mensaje.contenido_mensaje - 'progreso') || jsonb_build_object('texto', '', 'error', ${TEACHER_NOT_ALLOWED}::text)
    from sesiones_ia sesion inner join silabos on silabos.silabo_id = sesion.silabo_id
    where sesion.sesion_ia_id = mensaje.sesion_ia_id and mensaje.estado in ('pendiente', 'en_ejecucion') and ${syllabi}`)
  await db.$executeRaw(Prisma.sql`update sesiones_ia sesion set silabo_id = null, cerrada_en = coalesce(sesion.cerrada_en, now()),
      silabo_anterior = to_jsonb(asunto) - 'proceso_cerrado' || jsonb_build_object('estado', ${state}::text, 'motivo', ${reason}::text, 'fecha', now())
    from (${Prisma.raw(SYLLABUS_SUBJECT)}) asunto
    where sesion.silabo_id = asunto.silabo_id and asunto.silabo_id in (select silabos.silabo_id from silabos where ${syllabi})`)
}

export async function markChatsWithoutNewSyllabus(db: Writer, syllabusIds: string[]): Promise<void> {
  await db.$executeRaw(Prisma.sql`update sesiones_ia sesion set silabo_anterior = sesion.silabo_anterior || '{"estado": "eliminado"}'::jsonb
    where sesion.silabo_anterior ->> 'silabo_id' = any(${syllabusIds}::text[])
      and not exists (select 1 from silabos where silabos.paralelo_id::text = sesion.silabo_anterior ->> 'paralelo_id'
        and silabos.convocatoria_carrera_id::text = sesion.silabo_anterior ->> 'convocatoria_carrera_id')`)
}
