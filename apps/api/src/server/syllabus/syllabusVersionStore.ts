import { Prisma } from "../../generated/prisma/client"
import { fromEpoch, institutionDateSql, uuidList } from "../../prisma/sql"
import { authoredBySql, CURRENT_PROCESS, sameSubject, WRITER } from "./syllabusSql"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

/** Por qué se guardó: mientras escribía, o antes de que algo reemplazara o borrara lo escrito. */
type StoredReason = "avance" | "respuesta_borrada" | "copia_paralelo" | "recuperacion" | "cambio_plantilla" | "cambio_docente"
/** Los envíos no se copian: salen de `revisiones_silabo`. */
export type VersionReason = StoredReason | "envio"

export type VersionRow = { id: string; savedAt: number; reason: VersionReason; subject: string; parallel: string; period: string }
/** Respuestas con el formulario con que se dieron; las de otro periodo no traen lo que cambia en cada uno. */
export type EarlierAnswers = { answers: Record<string, unknown>; form: unknown; sameProcess: boolean }
export type StoredVersion = VersionRow & EarlierAnswers

type Kept = Exclude<StoredReason, "avance">

const COLUMNS = Prisma.raw("version_silabo_id, silabo_id, paralelo_id, convocatoria_carrera_id, usuario_id, respuestas, motivo, creado_en")

/** Cuánto dura cada copia: una igual de más duración basta, y una de menos sobra. */
const LASTS: Record<StoredReason, number> = { avance: 0, respuesta_borrada: 1, copia_paralelo: 1, recuperacion: 1, cambio_plantilla: 2, cambio_docente: 3 }
const reasonsThatLast = (test: (length: number) => boolean): string[] => Object.entries(LASTS).filter(([, length]) => test(length)).map(([reason]) => reason)

const ANSWERED = Prisma.sql`silabos.respuestas_silabo <> '{}'::jsonb`
/** Lo que trajo del periodo anterior sin escribir nada no es de quien deja el paralelo: sigue en aquel sílabo. */
const WRITTEN = Prisma.sql`${ANSWERED} and silabos.estado_silabo <> 'sin_iniciar'`

const IN_CHARGE = Prisma.sql`(select docente.usuario_id from docentes_vigentes_silabo docente where docente.silabo_id = silabos.silabo_id limit 1)`

/** De quién es la copia: de quien lo escribió si deja el paralelo; si no, de quien lo lleva hoy, que es quien puede recuperarla. */
const ownerOf = (reason: StoredReason, person: string | null): Prisma.Sql =>
  person !== null ? Prisma.sql`${person}::uuid` : reason === "cambio_docente" ? WRITER : Prisma.sql`coalesce(${IN_CHARGE}, ${WRITER})`

const alreadyKept = (owner: Prisma.Sql, reason: StoredReason): Prisma.Sql => Prisma.sql`exists (select 1 from versiones_silabo igual
  where igual.silabo_id = silabos.silabo_id and igual.usuario_id = ${owner} and igual.motivo in (${Prisma.join(reasonsThatLast((length) => length >= LASTS[reason]))})
    and (igual.respuestas = silabos.respuestas_silabo ${reason === "cambio_docente" ? Prisma.sql`or igual.creado_en >= silabos.guardado_en` : Prisma.empty}))`

/** Copia lo escrito en esos sílabos antes de reemplazarlo o de borrarlos. */
export async function keepVersions(executor: Executor, syllabusIds: string[], reason: Kept, now: number, person: string | null = null): Promise<void> {
  if (syllabusIds.length === 0) return
  const owner = ownerOf(reason, person)
  await executor.$executeRaw(Prisma.sql`insert into versiones_silabo (${COLUMNS})
    select gen_random_uuid(), silabos.silabo_id, silabos.paralelo_id, silabos.convocatoria_carrera_id, ${owner}, silabos.respuestas_silabo, ${reason}, ${fromEpoch(now)}
    from silabos where silabos.silabo_id in (${uuidList(syllabusIds)}) and ${reason === "cambio_docente" ? WRITTEN : ANSWERED} and ${owner} is not null and not ${alreadyKept(owner, reason)}`)
  await executor.$executeRaw(Prisma.sql`delete from versiones_silabo breve where breve.silabo_id in (${uuidList(syllabusIds)}) and breve.motivo in (${Prisma.join(reasonsThatLast((length) => length < LASTS[reason]))})
    and exists (select 1 from versiones_silabo larga where larga.silabo_id = breve.silabo_id and larga.usuario_id = breve.usuario_id and larga.motivo = ${reason} and larga.respuestas = breve.respuestas)`)
}

/** Mientras escribe: cómo estaba, una vez por hora de trabajo. De los días pasados queda solo la última de cada uno. */
export async function keepProgress(executor: Executor, syllabusId: string, now: number, person: string): Promise<void> {
  const owner = Prisma.sql`${person}::uuid`
  const kept = await executor.$executeRaw(Prisma.sql`insert into versiones_silabo (${COLUMNS})
    select gen_random_uuid(), silabos.silabo_id, silabos.paralelo_id, silabos.convocatoria_carrera_id, ${owner}, silabos.respuestas_silabo, 'avance', silabos.guardado_en
    from silabos where silabos.silabo_id = ${syllabusId}::uuid and ${ANSWERED} and silabos.guardado_en is not null
      and greatest(silabos.iniciado_en, (select max(anterior.creado_en) from versiones_silabo anterior where anterior.silabo_id = silabos.silabo_id and anterior.usuario_id = ${owner})) <= ${fromEpoch(now)} - interval '1 hour'
      and not ${alreadyKept(owner, "avance")}`)
  if (Number(kept) === 0) return
  const day = (column: string) => institutionDateSql(Prisma.raw(column))
  await executor.$executeRaw(Prisma.sql`delete from versiones_silabo vieja where vieja.silabo_id = ${syllabusId}::uuid and vieja.motivo = 'avance'
    and ${day("vieja.creado_en")} < ${institutionDateSql(fromEpoch(now))}
    and exists (select 1 from versiones_silabo ultima where ultima.silabo_id = vieja.silabo_id and ultima.usuario_id = vieja.usuario_id and ultima.motivo = 'avance'
      and ultima.creado_en > vieja.creado_en and ${day("ultima.creado_en")} = ${day("vieja.creado_en")})`)
}

/** Antes de quitar esas asignaciones: lo escrito en sus sílabos en curso queda a nombre de su autor. `asignacion` es la que se quita. */
export async function keepWorkOnLeaving(executor: Executor, assignments: Prisma.Sql, now: number): Promise<void> {
  const rows = await rowsOf<{ id: string }>(
    executor,
    Prisma.sql`select silabos.silabo_id::text as id from silabos inner join asignaciones_paralelo asignacion on asignacion.paralelo_id = silabos.paralelo_id and asignacion.asignacion_paralelo_activa = true
      inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabos.convocatoria_carrera_id and convocatoria.estado_convocatoria_carrera <> 'cerrado'
      where ${assignments}`,
  )
  await keepVersions(executor, rows.map((row) => row.id), "cambio_docente", now)
}

/** Lo que una persona conserva de un paralelo aunque su sílabo ya no exista: por eso no se eliminan el paralelo, el proceso ni la cuenta. */
export const leftBehind = (version: string): Prisma.Sql => Prisma.raw(`(${version}.motivo = 'cambio_docente' or ${version}.silabo_id is null)`)

/** Con el sílabo se van sus copias, menos la de quien dejó el paralelo y, si cambió el docente, también la de antes de un cambio de la plantilla. */
export async function forgetVersions(executor: Executor, syllabusIds: string[], teacherChanged = false): Promise<void> {
  if (syllabusIds.length === 0) return
  const kept = teacherChanged ? ["cambio_docente", "cambio_plantilla"] : ["cambio_docente"]
  await executor.$executeRaw(Prisma.sql`delete from versiones_silabo where silabo_id in (${uuidList(syllabusIds)}) and motivo not in (${Prisma.join(kept)})`)
}

/** De los procesos finalizados quedan solo las copias de quienes dejaron un paralelo: lo demás ya está en cada sílabo. */
export async function forgetFinishedVersions(executor: Executor): Promise<void> {
  await executor.$executeRaw`delete from versiones_silabo version using convocatorias_carreras convocatoria
    where convocatoria.convocatoria_carrera_id = version.convocatoria_carrera_id and convocatoria.estado_convocatoria_carrera = 'cerrado' and not ${leftBehind("version")}`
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

const COPIES = Prisma.raw("versiones_silabo")
/** Las copias y lo que se envió a revisión, que ya está completo en cada envío. */
const COPIES_AND_SENT = Prisma.sql`(select version_silabo_id, silabo_id, paralelo_id, convocatoria_carrera_id, usuario_id, respuestas, formulario, motivo, creado_en from versiones_silabo
  union all select envio.revision_silabo_id, envio.silabo_id, enviado.paralelo_id, enviado.convocatoria_carrera_id, envio.enviado_por, envio.contenido_enviado -> 'answers', envio.contenido_enviado -> 'form', 'envio', envio.enviado_en
    from revisiones_silabo envio inner join silabos enviado on enviado.silabo_id = envio.silabo_id where jsonb_typeof(envio.contenido_enviado -> 'answers') = 'object')`

/** Con qué formulario se respondió; el vigente solo si el proceso no guardó el suyo. */
const ANSWERED_WITH = Prisma.sql`coalesce(version.formulario, proceso.formulario_proceso, (select plantilla_silabo.formulario_plantilla from plantilla_silabo limit 1))`

const JOINS = Prisma.sql`inner join paralelos paralelo on paralelo.paralelo_id = version.paralelo_id
  inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
  inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = version.convocatoria_carrera_id
  inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
  inner join periodos_academicos periodo on periodo.periodo_academico_id = proceso.periodo_academico_id`

const FACTS = Prisma.sql`version.version_silabo_id::text as id, extract(epoch from version.creado_en)::bigint::text as "savedAt", version.motivo as reason,
  asignatura.nombre_asignatura as subject, paralelo.codigo_paralelo as parallel, periodo.codigo_periodo_academico as period`

/** Las de ese sílabo y las que esa persona conserva de paralelos de la misma materia que dejó; siempre solo las propias. */
const REACHABLE = (syllabusId: string, userId: string): Prisma.Sql => Prisma.sql`version.usuario_id = ${userId}::uuid and (version.silabo_id = ${syllabusId}::uuid
  or (version.motivo in ('cambio_docente', 'cambio_plantilla') and ${leftBehind("version")} and exists (select 1 from silabos propio inner join paralelos paralelo_propio on paralelo_propio.paralelo_id = propio.paralelo_id
    inner join asignaturas materia on materia.asignatura_id = paralelo_propio.asignatura_id
    where propio.silabo_id = ${syllabusId}::uuid and ${sameSubject("asignatura", "materia")})))`

/** Lo que esa persona escribió antes de la misma materia: lo de este periodo si el paralelo le volvió, su último sílabo finalizado o, si no hay, lo que dejó a medias. */
export async function previousAnswers(executor: Executor, syllabusId: string, userId: string): Promise<EarlierAnswers | null> {
  const [row] = await rowsOf<{ answers: string; form: string | null; sameProcess: boolean }>(
    executor,
    Prisma.sql`with propio as (select silabos.silabo_id, silabos.paralelo_id, silabos.convocatoria_carrera_id, materia.asignatura_id, materia.carrera_id, materia.malla_id, materia.nombre_asignatura
        from silabos inner join paralelos paralelo_propio on paralelo_propio.paralelo_id = silabos.paralelo_id inner join asignaturas materia on materia.asignatura_id = paralelo_propio.asignatura_id
        where silabos.silabo_id = ${syllabusId}::uuid),
      anterior as (select version.respuestas, ${ANSWERED_WITH} as formulario, version.convocatoria_carrera_id = propio.convocatoria_carrera_id as mismo_proceso,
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
  const list = async (source: Prisma.Sql, where: Prisma.Sql): Promise<VersionRow[]> =>
    (await rowsOf<Raw<VersionRow>>(executor, Prisma.sql`select ${FACTS} from ${source} version ${JOINS} where ${where} order by version.creado_en desc, version.version_silabo_id desc`)).map(versionOf)
  const one = async (source: Prisma.Sql, where: Prisma.Sql, syllabusId: string | null): Promise<StoredVersion | null> => {
    const [row] = await rowsOf<Raw<VersionRow> & { answers: string; form: string | null; sameProcess: boolean }>(
      executor,
      Prisma.sql`select ${FACTS}, version.respuestas::text as answers, ${ANSWERED_WITH}::text as form,
          exists (select 1 from silabos actual where actual.silabo_id = ${syllabusId}::uuid and actual.convocatoria_carrera_id = version.convocatoria_carrera_id) as "sameProcess"
        from ${source} version ${JOINS} where ${where} limit 1`,
    )
    return row ? { ...versionOf<VersionRow>(row), answers: JSON.parse(row.answers) as Record<string, unknown>, form: JSON.parse(row.form ?? "null"), sameProcess: row.sameProcess } : null
  }
  return {
    versions: (syllabusId: string, userId: string) => list(COPIES_AND_SENT, REACHABLE(syllabusId, userId)),
    version: (id: string, syllabusId: string, userId: string) => one(COPIES_AND_SENT, Prisma.sql`version.version_silabo_id = ${id}::uuid and ${REACHABLE(syllabusId, userId)}`, syllabusId),
    /** Lo que la persona escribió en este periodo en paralelos de su carrera que ya no están a su cargo. */
    keptOnLeaving: (userId: string, careerId: string) =>
      list(COPIES, Prisma.sql`version.usuario_id = ${userId}::uuid and version.motivo in ('cambio_docente', 'cambio_plantilla') and convocatoria.carrera_id = ${careerId}::uuid and proceso.convocatoria_universidad_id = ${CURRENT_PROCESS}
        and not exists (select 1 from silabos actual inner join docentes_vigentes_silabo docente on docente.silabo_id = actual.silabo_id
          where actual.paralelo_id = version.paralelo_id and actual.convocatoria_carrera_id = version.convocatoria_carrera_id and docente.usuario_id = ${userId}::uuid)`),
    keptVersion: (id: string, userId: string) => one(COPIES, Prisma.sql`version.version_silabo_id = ${id}::uuid and version.usuario_id = ${userId}::uuid`, null),
  }
}

export type VersionQueries = ReturnType<typeof versionQueriesOn>
