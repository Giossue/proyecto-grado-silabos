import type { AssistantChatSort, AssistantSpendingSort, ListSort } from "@silabos/shared/schemas/listSort"
import type { SpendingGroup } from "@silabos/shared/schemas/assistantUsage"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { accentMatches, isoText } from "../../prisma/sql"
import { PAST_SYLLABUS_SUBJECT, SYLLABUS_SUBJECT } from "./sessionStore"
import { sessionMessages } from "./teacherAssistantStore"
import type { AssistantUsageRepository, ChatRow, SpendingRow, UsageFilters, UsageTotals } from "./usageListing"

const SUBJECT = Prisma.raw("asunto.asignatura")
const CAREER = Prisma.raw(`case when (select count(*) from carreras igual where igual.nombre_carrera = carrera.nombre_carrera) > 1
  then carrera.nombre_carrera || ' · ' || carrera.codigo_carrera else coalesce(carrera.nombre_carrera, asunto.carrera) end`)
const MODEL = Prisma.raw("nullif(respuesta.contenido_mensaje ->> 'version_pasarela', '')")
const COST = "(respuesta.contenido_mensaje ->> 'costo_usd')::numeric"

const STATE = Prisma.raw(`case when sesion.silabo_anterior is not null then 'silabo_' || (sesion.silabo_anterior ->> 'estado')
  when sesion.cerrada_en is not null then 'cerrado' when asunto.proceso_cerrado then 'proceso_cerrado' else 'abierto' end`)
const PERIOD_CODE = Prisma.raw("coalesce(periodo.codigo_periodo_academico, asunto.periodo)")

const SCOPE = `from sesiones_ia sesion
  inner join usuarios usuario on usuario.usuario_id = sesion.usuario_id
  inner join lateral (${SYLLABUS_SUBJECT} where silabo.silabo_id = sesion.silabo_id union all ${PAST_SYLLABUS_SUBJECT}) asunto on true
  left join carreras carrera on carrera.carrera_id = asunto.carrera_id
  left join facultades facultad on facultad.facultad_id = carrera.facultad_id
  left join periodos_academicos periodo on periodo.periodo_academico_id = asunto.periodo_academico_id`

const CHATS = Prisma.raw(`${SCOPE}
  inner join lateral (select count(*)::int as preguntas, sum(${COST}) as costo, max(respuesta.creado_en) as ultimo
    from mensajes_ia respuesta where respuesta.sesion_ia_id = sesion.sesion_ia_id and respuesta.rol = 'asistente') uso on uso.preguntas > 0`)

const ANSWERS = Prisma.raw(`${SCOPE}
  inner join mensajes_ia respuesta on respuesta.sesion_ia_id = sesion.sesion_ia_id and respuesta.rol = 'asistente'`)

const CHAT_COLUMNS = Prisma.sql`sesion.sesion_ia_id::text as id, usuario.nombre_usuario as teacher, ${SUBJECT} as subject, asunto.codigo as code,
  asunto.paralelo as parallel, ${CAREER} as career, facultad.nombre_facultad as faculty, ${PERIOD_CODE} as period,
  uso.preguntas as questions, uso.costo::float8 as usd, ${isoText(Prisma.raw("sesion.creado_en"))} as "startedAt", ${isoText(Prisma.raw("uso.ultimo"))} as "lastAt",
  ${STATE} as state, sesion.silabo_anterior ->> 'motivo' as reason,
  ${isoText(Prisma.raw("coalesce((sesion.silabo_anterior ->> 'fecha')::timestamptz, sesion.cerrada_en)"))} as "endedAt"`

const CHAT_ORDER: Record<AssistantChatSort, Prisma.Sql> = {
  teacher: Prisma.raw("usuario.nombre_usuario"),
  subject: SUBJECT,
  career: CAREER,
  period: Prisma.raw("periodo.fecha_fin_periodo"),
  state: STATE,
  questions: Prisma.raw("uso.preguntas"),
  cost: Prisma.raw("uso.costo"),
  last: Prisma.raw("uso.ultimo"),
}

const GROUPS: Record<SpendingGroup, { id: Prisma.Sql; name: Prisma.Sql }> = {
  periodo: { id: Prisma.raw("asunto.periodo_academico_id::text"), name: PERIOD_CODE },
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

function conditions({ search, periodId, facultyId, careerId, teacherId, state }: UsageFilters): Prisma.Sql {
  const where = [
    ...(search === null ? [] : [Prisma.sql`(${accentMatches(Prisma.raw("usuario.nombre_usuario"), search)} or ${accentMatches(Prisma.sql`(${SUBJECT})`, search)})`]),
    ...(periodId === null ? [] : [Prisma.sql`asunto.periodo_academico_id = ${periodId}::uuid`]),
    ...(facultyId === null ? [] : [Prisma.sql`carrera.facultad_id = ${facultyId}::uuid`]),
    ...(careerId === null ? [] : [Prisma.sql`carrera.carrera_id = ${careerId}::uuid`]),
    ...(teacherId === null ? [] : [Prisma.sql`usuario.usuario_id = ${teacherId}::uuid`]),
    ...(state === null ? [] : [Prisma.sql`${STATE} = ${state}`]),
  ]
  return where.length === 0 ? Prisma.sql`true` : Prisma.join(where, " and ")
}

const direction = (sort: { direction: string }): Prisma.Sql => Prisma.raw(sort.direction)

type OptionRow = { period: string; code: string; faculty: string | null; facultyName: string | null; career: string | null; careerName: string }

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
        where jsonb_exists(documento.indice_documento, 'costo_usd') and ${conditions({ search: null, periodId: null, facultyId, careerId, teacherId: null, state: null })}`
      return row ?? { documents: 0, usd: 0 }
    },
    async options(teacherId) {
      const [teacher] = teacherId === null ? [] : await db.$queryRaw<{ id: string; name: string }[]>`select usuario_id::text as id, nombre_usuario as name from usuarios where usuario_id = ${teacherId}::uuid`
      const rows = await db.$queryRaw<OptionRow[]>`select distinct asunto.periodo_academico_id::text as period, ${PERIOD_CODE} as code, periodo.fecha_fin_periodo,
          facultad.facultad_id::text as faculty, facultad.nombre_facultad as "facultyName", carrera.carrera_id::text as career, ${CAREER} as "careerName"
        ${CHATS} order by periodo.fecha_fin_periodo desc nulls last`
      return {
        periods: distinct(rows, ({ period }) => period, ({ period: id, code }) => ({ id, code })),
        faculties: distinct(rows, ({ faculty }) => faculty, ({ faculty, facultyName }) => ({ id: faculty ?? "", name: facultyName ?? "" })).toSorted(byName),
        careers: distinct(rows, ({ career }) => career, ({ career, careerName: name }) => ({ id: career ?? "", name })).toSorted(byName),
        teacher: teacher ?? null,
      }
    },
    async chat(id) {
      const [row] = await db.$queryRaw<ChatRow[]>`select ${CHAT_COLUMNS} ${CHATS} where sesion.sesion_ia_id = ${id}::uuid limit 1`
      return row === undefined ? null : { ...row, messages: await sessionMessages(db, id) }
    },
  }
}
