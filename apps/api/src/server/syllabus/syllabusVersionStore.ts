import { Prisma } from "../../generated/prisma/client"
import { fromEpoch, institutionDateSql, uuidList } from "../../prisma/sql"
import { authoredBySql, CURRENT_PROCESS, sameSubject, WRITER } from "./syllabusSql"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

/** Por qué se guardó: mientras escribía, o antes de que algo reemplazara o borrara lo escrito. */
export type VersionReason = "avance" | "respuesta_borrada" | "copia_paralelo" | "recuperacion" | "cambio_plantilla" | "cambio_docente"

export type VersionRow = { id: string; savedAt: number; reason: VersionReason; subject: string; parallel: string; period: string }
/** Respuestas con el formulario con que se dieron; las de otro periodo no traen lo que cambia en cada uno. */
export type EarlierAnswers = { answers: Record<string, unknown>; form: unknown; sameProcess: boolean }
export type StoredVersion = VersionRow & EarlierAnswers

type Kept = Exclude<VersionReason, "avance">

const COLUMNS = Prisma.raw("version_silabo_id, silabo_id, paralelo_id, convocatoria_carrera_id, usuario_id, respuestas, motivo, creado_en")

/** Lo que trajo del periodo anterior sin escribir nada no cuenta: sigue en aquel sílabo. */
const WRITTEN = Prisma.sql`silabos.estado_silabo <> 'sin_iniciar' and silabos.respuestas_silabo <> '{}'::jsonb`

const notKept = (same: Prisma.Sql = Prisma.empty): Prisma.Sql =>
  Prisma.sql`not exists (select 1 from versiones_silabo igual where igual.silabo_id = silabos.silabo_id and igual.respuestas = silabos.respuestas_silabo ${same})`

/** Copia lo escrito en esos sílabos antes de reemplazarlo o de borrarlos. */
export async function keepVersions(executor: Executor, syllabusIds: string[], reason: Kept, now: number, writer: string | null = null): Promise<void> {
  if (syllabusIds.length === 0) return
  const author = Prisma.sql`coalesce(${WRITER}, ${writer}::uuid)`
  await executor.$executeRaw(Prisma.sql`insert into versiones_silabo (${COLUMNS})
    select gen_random_uuid(), silabos.silabo_id, silabos.paralelo_id, silabos.convocatoria_carrera_id, ${author}, silabos.respuestas_silabo, ${reason}, ${fromEpoch(now)}
    from silabos where silabos.silabo_id in (${uuidList(syllabusIds)}) and ${WRITTEN} and ${author} is not null
      and ${reason === "cambio_docente" ? notKept(Prisma.sql`and igual.motivo = 'cambio_docente'`) : notKept()}`)
}

/** Mientras escribe: cómo estaba, una vez por hora de trabajo y al empezar a cambiar lo que ya envió. De los días pasados queda solo la última de cada uno. */
export async function keepProgress(executor: Executor, syllabusId: string, now: number): Promise<void> {
  const kept = await executor.$executeRaw(Prisma.sql`insert into versiones_silabo (${COLUMNS})
    select gen_random_uuid(), silabos.silabo_id, silabos.paralelo_id, silabos.convocatoria_carrera_id, ${WRITER}, silabos.respuestas_silabo, 'avance', silabos.guardado_en
    from silabos where silabos.silabo_id = ${syllabusId}::uuid and ${WRITTEN} and silabos.guardado_en is not null and ${WRITER} is not null
      and (greatest(silabos.iniciado_en, (select max(anterior.creado_en) from versiones_silabo anterior where anterior.silabo_id = silabos.silabo_id)) <= ${fromEpoch(now)} - interval '1 hour'
        or exists (select 1 from revisiones_silabo envio where envio.silabo_id = silabos.silabo_id and envio.enviado_en >= silabos.guardado_en))
      and ${notKept()}`)
  if (Number(kept) === 0) return
  const day = (column: string) => institutionDateSql(Prisma.raw(column))
  await executor.$executeRaw(Prisma.sql`delete from versiones_silabo vieja where vieja.silabo_id = ${syllabusId}::uuid and vieja.motivo = 'avance'
    and ${day("vieja.creado_en")} < ${institutionDateSql(fromEpoch(now))}
    and exists (select 1 from versiones_silabo ultima where ultima.silabo_id = vieja.silabo_id and ultima.motivo = 'avance'
      and ultima.creado_en > vieja.creado_en and ${day("ultima.creado_en")} = ${day("vieja.creado_en")})`)
}

/** Al eliminarse un sílabo queda la copia de quien dejó el paralelo; los avances y las demás se van con él. */
export async function forgetVersions(executor: Executor, syllabusIds: string[]): Promise<void> {
  if (syllabusIds.length === 0) return
  await executor.$executeRaw(Prisma.sql`delete from versiones_silabo where silabo_id in (${uuidList(syllabusIds)}) and motivo <> 'cambio_docente'`)
}

/** De los procesos finalizados quedan solo las copias de quienes dejaron un paralelo: lo demás ya está en cada sílabo. */
export async function forgetFinishedVersions(executor: Executor): Promise<void> {
  await executor.$executeRaw`delete from versiones_silabo version using convocatorias_carreras convocatoria
    where convocatoria.convocatoria_carrera_id = version.convocatoria_carrera_id and convocatoria.estado_convocatoria_carrera = 'cerrado' and version.motivo <> 'cambio_docente'`
}

/** Desde ahora el proceso se responde con el formulario vigente; lo guardado antes recuerda con cuál se respondió. */
export async function adoptCurrentForm(executor: Executor, processId: string): Promise<void> {
  const current = Prisma.sql`(select plantilla_silabo.formulario_plantilla from plantilla_silabo limit 1)`
  await executor.$executeRaw(Prisma.sql`update versiones_silabo version set formulario = proceso.formulario_proceso
    from convocatorias_carreras convocatoria inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
    where convocatoria.convocatoria_carrera_id = version.convocatoria_carrera_id and proceso.convocatoria_universidad_id = ${processId}::uuid
      and version.formulario is null and proceso.formulario_proceso is distinct from ${current}`)
  await executor.$executeRaw(Prisma.sql`update convocatorias_universidad set formulario_proceso = ${current} where convocatoria_universidad_id = ${processId}::uuid`)
}

export async function processForm(executor: Executor, processId: string): Promise<unknown> {
  const [row] = await rowsOf<{ form: string | null }>(
    executor,
    Prisma.sql`select formulario_proceso::text as form from convocatorias_universidad where convocatoria_universidad_id = ${processId}::uuid limit 1`,
  )
  return JSON.parse(row?.form ?? "null")
}

const JOINS = Prisma.sql`inner join paralelos paralelo on paralelo.paralelo_id = version.paralelo_id
  inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
  inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = version.convocatoria_carrera_id
  inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
  inner join periodos_academicos periodo on periodo.periodo_academico_id = proceso.periodo_academico_id`

const FACTS = Prisma.sql`version.version_silabo_id::text as id, extract(epoch from version.creado_en)::bigint::text as "savedAt", version.motivo as reason,
  asignatura.nombre_asignatura as subject, paralelo.codigo_paralelo as parallel, periodo.codigo_periodo_academico as period`

/** Las de ese sílabo y las que esa persona conserva de paralelos de la misma materia que dejó; siempre solo las propias. */
const REACHABLE = (syllabusId: string, userId: string): Prisma.Sql => Prisma.sql`version.usuario_id = ${userId}::uuid and (version.silabo_id = ${syllabusId}::uuid
  or (version.motivo = 'cambio_docente' and exists (select 1 from silabos propio inner join paralelos paralelo_propio on paralelo_propio.paralelo_id = propio.paralelo_id
    inner join asignaturas materia on materia.asignatura_id = paralelo_propio.asignatura_id
    where propio.silabo_id = ${syllabusId}::uuid and ${sameSubject("asignatura", "materia")})))`

/** Lo que esa persona escribió antes de la misma materia: lo de este periodo si el paralelo le volvió, su último sílabo finalizado o, si no hay, lo que dejó a medias. */
export async function previousAnswers(executor: Executor, syllabusId: string, userId: string): Promise<EarlierAnswers | null> {
  const [row] = await rowsOf<{ answers: string; form: string | null; sameProcess: boolean }>(
    executor,
    Prisma.sql`with propio as (select silabos.silabo_id, silabos.paralelo_id, silabos.convocatoria_carrera_id, materia.asignatura_id, materia.carrera_id, materia.malla_id, materia.nombre_asignatura
        from silabos inner join paralelos paralelo_propio on paralelo_propio.paralelo_id = silabos.paralelo_id inner join asignaturas materia on materia.asignatura_id = paralelo_propio.asignatura_id
        where silabos.silabo_id = ${syllabusId}::uuid),
      anterior as (select version.respuestas, coalesce(version.formulario, proceso.formulario_proceso) as formulario, version.convocatoria_carrera_id = propio.convocatoria_carrera_id as mismo_proceso,
          case when version.convocatoria_carrera_id = propio.convocatoria_carrera_id then 0 else 2 end as orden,
          version.paralelo_id = propio.paralelo_id as mismo_paralelo, asignatura.asignatura_id = propio.asignatura_id as misma_materia, version.creado_en as momento
        from versiones_silabo version ${JOINS} inner join propio on ${sameSubject("asignatura", "propio")}
        where version.usuario_id = ${userId}::uuid and version.motivo = 'cambio_docente'
        union all
        select silabos.respuestas_silabo, proceso.formulario_proceso, false, 1, silabos.paralelo_id = propio.paralelo_id, asignatura.asignatura_id = propio.asignatura_id, silabos.iniciado_en
        from silabos inner join paralelos paralelo on paralelo.paralelo_id = silabos.paralelo_id
          inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
          inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabos.convocatoria_carrera_id
          inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
          inner join propio on ${sameSubject("asignatura", "propio")}
        where silabos.silabo_id <> propio.silabo_id and silabos.iniciado_en is not null and silabos.respuestas_silabo <> '{}'::jsonb
          and convocatoria.estado_convocatoria_carrera = 'cerrado' and ${authoredBySql(userId)})
      select respuestas::text as answers, formulario::text as form, mismo_proceso as "sameProcess" from anterior
      order by orden, mismo_paralelo desc, misma_materia desc, momento desc limit 1`,
  )
  return row ? { answers: JSON.parse(row.answers) as Record<string, unknown>, form: JSON.parse(row.form ?? "null"), sameProcess: row.sameProcess } : null
}

type Raw<T extends VersionRow> = Omit<T, "savedAt"> & { savedAt: string }

const versionOf = <T extends VersionRow>(row: Raw<T>): T => ({ ...row, savedAt: Number(row.savedAt) }) as unknown as T

export function versionQueriesOn(executor: Executor) {
  const list = async (where: Prisma.Sql): Promise<VersionRow[]> =>
    (await rowsOf<Raw<VersionRow>>(executor, Prisma.sql`select ${FACTS} from versiones_silabo version ${JOINS} where ${where} order by version.creado_en desc, version.version_silabo_id desc`)).map(versionOf)
  const one = async (where: Prisma.Sql, syllabusId: string | null): Promise<StoredVersion | null> => {
    const [row] = await rowsOf<Raw<VersionRow> & { answers: string; form: string | null; sameProcess: boolean }>(
      executor,
      Prisma.sql`select ${FACTS}, version.respuestas::text as answers, coalesce(version.formulario, proceso.formulario_proceso)::text as form,
          exists (select 1 from silabos actual where actual.silabo_id = ${syllabusId}::uuid and actual.convocatoria_carrera_id = version.convocatoria_carrera_id) as "sameProcess"
        from versiones_silabo version ${JOINS} where ${where} limit 1`,
    )
    return row ? { ...versionOf<VersionRow>(row), answers: JSON.parse(row.answers) as Record<string, unknown>, form: JSON.parse(row.form ?? "null"), sameProcess: row.sameProcess } : null
  }
  return {
    versions: (syllabusId: string, userId: string) => list(REACHABLE(syllabusId, userId)),
    version: (id: string, syllabusId: string, userId: string) => one(Prisma.sql`version.version_silabo_id = ${id}::uuid and ${REACHABLE(syllabusId, userId)}`, syllabusId),
    /** Lo último que la persona escribió en este periodo en cada paralelo de su carrera que ya no está a su cargo. */
    keptOnLeaving: (userId: string, careerId: string) =>
      list(Prisma.sql`version.usuario_id = ${userId}::uuid and version.motivo = 'cambio_docente' and convocatoria.carrera_id = ${careerId}::uuid and proceso.convocatoria_universidad_id = ${CURRENT_PROCESS}
        and not exists (select 1 from silabos actual inner join docentes_vigentes_silabo docente on docente.silabo_id = actual.silabo_id
          where actual.paralelo_id = version.paralelo_id and actual.convocatoria_carrera_id = version.convocatoria_carrera_id and docente.usuario_id = ${userId}::uuid)
        and not exists (select 1 from versiones_silabo posterior where posterior.usuario_id = version.usuario_id and posterior.motivo = version.motivo and posterior.paralelo_id = version.paralelo_id
          and posterior.convocatoria_carrera_id = version.convocatoria_carrera_id and (posterior.creado_en, posterior.version_silabo_id) > (version.creado_en, version.version_silabo_id))`),
    keptVersion: (id: string, userId: string) => one(Prisma.sql`version.version_silabo_id = ${id}::uuid and version.usuario_id = ${userId}::uuid`, null),
  }
}

export type VersionQueries = ReturnType<typeof versionQueriesOn>
