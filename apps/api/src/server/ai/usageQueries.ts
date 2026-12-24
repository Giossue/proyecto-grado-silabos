import type { AssistantChatSort, AssistantSpendingSort, ListSort } from "@silabos/shared/schemas/listSort"
import type { SpendingGroup } from "@silabos/shared/schemas/assistantUsage"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { accentMatches, isoText } from "../../prisma/sql"
import { sessionMessages } from "./teacherAssistantStore"
import type { AssistantUsageRepository, ChatRow, SpendingRow, UsageFilters, UsageTotals } from "./usageListing"

const SUBJECT = Prisma.raw(`case when jsonb_typeof(silabo.datos_academicos_silabo #> '{subject,name}') = 'string'
  then silabo.datos_academicos_silabo #>> '{subject,name}' else asignatura.nombre_asignatura end`)
const CAREER = Prisma.raw(`case when (select count(*) from carreras igual where igual.nombre_carrera = carrera.nombre_carrera) > 1
  then carrera.nombre_carrera || ' · ' || carrera.codigo_carrera else carrera.nombre_carrera end`)
const MODEL = Prisma.raw("nullif(respuesta.contenido_mensaje ->> 'version_pasarela', '')")
const COST = "(respuesta.contenido_mensaje ->> 'costo_usd')::numeric"

const SCOPE = `from sesiones_ia sesion
  inner join silabos silabo on silabo.silabo_id = sesion.silabo_id
  inner join usuarios usuario on usuario.usuario_id = sesion.usuario_id
  inner join paralelos paralelo on paralelo.paralelo_id = silabo.paralelo_id
  inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
  inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabo.convocatoria_carrera_id
  inner join carreras carrera on carrera.carrera_id = convocatoria.carrera_id
  left join facultades facultad on facultad.facultad_id = carrera.facultad_id
  inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
  inner join periodos_academicos periodo on periodo.periodo_academico_id = proceso.periodo_academico_id`

const CHATS = Prisma.raw(`${SCOPE}
  inner join lateral (select count(*)::int as preguntas, sum(${COST}) as costo, max(respuesta.creado_en) as ultimo
    from mensajes_ia respuesta where respuesta.sesion_ia_id = sesion.sesion_ia_id and respuesta.rol = 'asistente') uso on uso.preguntas > 0`)

const ANSWERS = Prisma.raw(`${SCOPE}
  inner join mensajes_ia respuesta on respuesta.sesion_ia_id = sesion.sesion_ia_id and respuesta.rol = 'asistente'`)

const CHAT_COLUMNS = Prisma.sql`sesion.sesion_ia_id::text as id, usuario.nombre_usuario as teacher, ${SUBJECT} as subject, asignatura.codigo_asignatura as code,
  paralelo.codigo_paralelo as parallel, ${CAREER} as career, facultad.nombre_facultad as faculty, periodo.codigo_periodo_academico as period,
  uso.preguntas as questions, uso.costo::float8 as usd, ${isoText(Prisma.raw("sesion.creado_en"))} as "startedAt", ${isoText(Prisma.raw("uso.ultimo"))} as "lastAt",
  sesion.cerrada_en is not null as closed`

const CHAT_ORDER: Record<AssistantChatSort, Prisma.Sql> = {
  teacher: Prisma.raw("usuario.nombre_usuario"),
  subject: SUBJECT,
  career: CAREER,
  period: Prisma.raw("periodo.fecha_fin_periodo"),
  questions: Prisma.raw("uso.preguntas"),
  cost: Prisma.raw("uso.costo"),
  last: Prisma.raw("uso.ultimo"),
}

const GROUPS: Record<SpendingGroup, { id: Prisma.Sql; name: Prisma.Sql }> = {
  periodo: { id: Prisma.raw("periodo.periodo_academico_id::text"), name: Prisma.raw("periodo.codigo_periodo_academico") },
  facultad: { id: Prisma.raw("facultad.facultad_id::text"), name: Prisma.raw("facultad.nombre_facultad") },
  carrera: { id: Prisma.raw("carrera.carrera_id::text"), name: CAREER },
  docente: { id: Prisma.raw("usuario.usuario_id::text"), name: Prisma.raw("usuario.nombre_usuario") },
  modelo: { id: MODEL, name: MODEL },
}

const SPENDING_ORDER: Record<AssistantSpendingSort, Prisma.Sql> = {
  name: Prisma.raw("name"),
  chats: Prisma.raw("chats"),
  questions: Prisma.raw("questions"),
  average: Prisma.raw("average"),
  cost: Prisma.raw("usd"),
}

function conditions({ search, periodId, facultyId, careerId, teacherId }: UsageFilters): Prisma.Sql {
  const where = [
    ...(search === null ? [] : [Prisma.sql`(${accentMatches(Prisma.raw("usuario.nombre_usuario"), search)} or ${accentMatches(Prisma.sql`(${SUBJECT})`, search)})`]),
    ...(periodId === null ? [] : [Prisma.sql`periodo.periodo_academico_id = ${periodId}::uuid`]),
    ...(facultyId === null ? [] : [Prisma.sql`carrera.facultad_id = ${facultyId}::uuid`]),
    ...(careerId === null ? [] : [Prisma.sql`carrera.carrera_id = ${careerId}::uuid`]),
    ...(teacherId === null ? [] : [Prisma.sql`usuario.usuario_id = ${teacherId}::uuid`]),
  ]
  return where.length === 0 ? Prisma.sql`true` : Prisma.join(where, " and ")
}

const direction = (sort: { direction: string }): Prisma.Sql => Prisma.raw(sort.direction)

type OptionRow = { period: string; code: string; faculty: string | null; facultyName: string | null; career: string; careerName: string }

const distinct = <T>(rows: OptionRow[], key: (row: OptionRow) => string | null, value: (row: OptionRow) => T): T[] => [...new Map(rows.flatMap((row) => (key(row) === null ? [] : [[key(row), value(row)] as const]))).values()]
const byName = (left: { name: string }, right: { name: string }): number => left.name.localeCompare(right.name, "es")

export function assistantUsageOn(db: Db): AssistantUsageRepository {
  return {
    async chats(filters, page, perPage, sort: ListSort<AssistantChatSort>) {
      const where = conditions(filters)
      const [counted] = await db.$queryRaw<{ total: number }[]>`select count(*)::int as total ${CHATS} where ${where}`
      const order = sort === null ? Prisma.sql`uso.ultimo desc` : Prisma.sql`${CHAT_ORDER[sort.column]} ${direction(sort)} nulls last, uso.ultimo desc`
      const items = await db.$queryRaw<ChatRow[]>`select ${CHAT_COLUMNS} ${CHATS} where ${where} order by ${order}, sesion.sesion_ia_id asc limit ${perPage} offset ${(page - 1) * perPage}`
      return { total: counted?.total ?? 0, items }
    },
    async spending(group, filters, page, perPage, sort: ListSort<AssistantSpendingSort>) {
      const { id, name } = GROUPS[group]
      const grouped = Prisma.sql`select ${id} as id, ${name} as name, count(distinct sesion.sesion_ia_id)::int as chats, count(*)::int as questions, sum(${Prisma.raw(COST)})::float8 as usd, avg(${Prisma.raw(COST)})::float8 as average
        ${ANSWERS} where ${conditions(filters)} group by 1, 2`
      const [counted] = await db.$queryRaw<{ total: number }[]>`select count(*)::int as total from (${grouped}) grupos`
      const order = sort === null ? Prisma.sql`usd desc nulls last` : Prisma.sql`${SPENDING_ORDER[sort.column]} ${direction(sort)} nulls last`
      const items = await db.$queryRaw<SpendingRow[]>`select * from (${grouped}) grupos order by ${order}, name asc, id asc limit ${perPage} offset ${(page - 1) * perPage}`
      return { total: counted?.total ?? 0, items }
    },
    async totals(filters) {
      const [row] = await db.$queryRaw<UsageTotals[]>`select count(distinct sesion.sesion_ia_id)::int as chats, count(*)::int as questions, sum(${Prisma.raw(COST)})::float8 as usd
        ${ANSWERS} where ${conditions(filters)}`
      return row ?? { chats: 0, questions: 0, usd: null }
    },
    async cards({ facultyId, careerId }) {
      const [row] = await db.$queryRaw<{ documents: number; usd: number }[]>`select count(*)::int as documents, coalesce(sum((documento.indice_documento ->> 'costo_usd')::numeric), 0)::float8 as usd
        from documentos_apoyo documento inner join carreras carrera on carrera.carrera_id = documento.carrera_id
        where jsonb_exists(documento.indice_documento, 'costo_usd') and ${conditions({ search: null, periodId: null, facultyId, careerId, teacherId: null })}`
      return row ?? { documents: 0, usd: 0 }
    },
    async options(teacherId) {
      const [teacher] = teacherId === null ? [] : await db.$queryRaw<{ id: string; name: string }[]>`select usuario_id::text as id, nombre_usuario as name from usuarios where usuario_id = ${teacherId}::uuid`
      const rows = await db.$queryRaw<OptionRow[]>`select distinct periodo.periodo_academico_id::text as period, periodo.codigo_periodo_academico as code, periodo.fecha_fin_periodo,
          facultad.facultad_id::text as faculty, facultad.nombre_facultad as "facultyName", carrera.carrera_id::text as career, ${CAREER} as "careerName"
        ${CHATS} order by periodo.fecha_fin_periodo desc`
      return {
        periods: distinct(rows, ({ period }) => period, ({ period: id, code }) => ({ id, code })),
        faculties: distinct(rows, ({ faculty }) => faculty, ({ faculty, facultyName }) => ({ id: faculty ?? "", name: facultyName ?? "" })).toSorted(byName),
        careers: distinct(rows, ({ career }) => career, ({ career: id, careerName: name }) => ({ id, name })).toSorted(byName),
        teacher: teacher ?? null,
      }
    },
    async chat(id) {
      const [row] = await db.$queryRaw<ChatRow[]>`select ${CHAT_COLUMNS} ${CHATS} where sesion.sesion_ia_id = ${id}::uuid limit 1`
      return row === undefined ? null : { ...row, messages: await sessionMessages(db, id) }
    },
  }
}
