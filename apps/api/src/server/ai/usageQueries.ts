import type { AssistantChatSort, AssistantSpendingSort, ListSort } from "@silabos/shared/schemas/listSort"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { accentMatches, isoText } from "../../prisma/sql"
import { institutionTimezone } from "../shared/clock"
import { consumptionOfSession } from "./consumption"
import { PAST_SYLLABUS_SUBJECT, SYLLABUS_SUBJECT } from "./sessionStore"
import { sessionMessages } from "./teacherAssistantStore"
import type { AssistantUsageRepository, ChatRow, SpendingDays, SpendingPoint, SpendingRow, SpendingTotals, SpendingView, UsageFilters, UsageTotals } from "./usageListing"

const SUBJECT = Prisma.raw("asunto.asignatura")
const CAREER = Prisma.raw(`case when (select count(*) from carreras igual where igual.nombre_carrera = carrera.nombre_carrera) > 1
  then carrera.nombre_carrera || ' · ' || carrera.codigo_carrera else coalesce(carrera.nombre_carrera, asunto.carrera) end`)
const COST = "(select sum(gasto.costo_usd) from consumo_ia gasto where gasto.referencia_id = respuesta.mensaje_ia_id)"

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

const SPENT = Prisma.raw(`from consumo_ia consumo
  left join usuarios usuario on usuario.usuario_id = consumo.usuario_id
  left join carreras carrera on carrera.carrera_id = consumo.carrera_id
  left join facultades facultad on facultad.facultad_id = carrera.facultad_id
  left join periodos_academicos periodo on periodo.periodo_academico_id = consumo.periodo_academico_id
  left join mensajes_ia respuesta on respuesta.mensaje_ia_id = consumo.referencia_id
  left join sesiones_ia sesion on sesion.sesion_ia_id = respuesta.sesion_ia_id
  left join lateral (${SYLLABUS_SUBJECT} where silabo.silabo_id = sesion.silabo_id union all ${PAST_SYLLABUS_SUBJECT}) asunto on true`)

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

const GROUPS: Record<SpendingView, { id: Prisma.Sql; name: Prisma.Sql }> = {
  uso: { id: Prisma.raw("consumo.uso"), name: Prisma.raw("consumo.uso") },
  periodo: { id: Prisma.raw("consumo.periodo_academico_id::text"), name: PERIOD_CODE },
  facultad: { id: Prisma.raw("facultad.facultad_id::text"), name: Prisma.raw("facultad.nombre_facultad") },
  carrera: { id: Prisma.raw("carrera.carrera_id::text"), name: CAREER },
  docente: { id: Prisma.raw("usuario.usuario_id::text"), name: Prisma.raw("usuario.nombre_usuario") },
  modelo: { id: Prisma.raw("consumo.modelo"), name: Prisma.raw("consumo.modelo") },
}

const SPENDING_ORDER: Record<AssistantSpendingSort, Prisma.Sql> = {
  name: Prisma.raw("name"),
  chats: Prisma.raw("chats"),
  questions: Prisma.raw("questions"),
  average: Prisma.raw("average"),
  cost: Prisma.raw("usd"),
}


const SPENT_DAY = Prisma.sql`(consumo.creado_en at time zone ${institutionTimezone()})`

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

const during = (days: SpendingDays | null): Prisma.Sql => (days === null ? Prisma.sql`true` : Prisma.sql`${SPENT_DAY}::date between ${days.from}::date and ${days.to}::date`)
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
    async spending(group, days, page, perPage, sort: ListSort<AssistantSpendingSort>) {
      const { id, name } = GROUPS[group]
      const questions = group === "uso" ? Prisma.sql`sum(consumo.veces)` : Prisma.sql`count(distinct respuesta.mensaje_ia_id)`
      const asked = group === "uso" ? Prisma.sql`true` : Prisma.sql`respuesta.mensaje_ia_id is not null`
      const grouped = Prisma.sql`select ${id} as id, ${name} as name, count(distinct sesion.sesion_ia_id)::int as chats, ${questions}::int as questions, sum(consumo.costo_usd)::float8 as usd,
          (sum(consumo.costo_usd) filter (where ${asked}) / nullif(${questions}, 0))::float8 as average
        ${SPENT} where ${during(days)} group by 1, 2`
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
    async spendingTotals(days) {
      const [row] = await db.$queryRaw<SpendingTotals[]>`select count(distinct sesion.sesion_ia_id)::int as chats, count(distinct respuesta.mensaje_ia_id)::int as questions, coalesce(sum(consumo.costo_usd), 0)::float8 as usd,
          coalesce(sum(consumo.costo_usd) filter (where respuesta.mensaje_ia_id is not null), 0)::float8 as asked
        ${SPENT} where ${during(days)}`
      return row ?? { chats: 0, questions: 0, usd: 0, asked: 0 }
    },
    spendingSeries: (days, unit) =>
      db.$queryRaw<SpendingPoint[]>`select to_char(date_trunc(${unit}, ${SPENT_DAY}), 'YYYY-MM-DD') as date, consumo.uso as use, sum(consumo.costo_usd)::float8 as usd
        from consumo_ia consumo where ${during(days)} group by 1, 2 order by 1, 2`,
    async firstSpending(days) {
      const [row] = await db.$queryRaw<{ date: string | null }[]>`select to_char(min(${SPENT_DAY}), 'YYYY-MM-DD') as date from consumo_ia consumo where ${during(days)}`
      return row?.date ?? null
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
      if (row === undefined) return null
      const [messages, consumption] = await Promise.all([sessionMessages(db, id), consumptionOfSession(db, id)])
      return { ...row, messages: messages.map((message) => ({ ...message, consumption: consumption.get(message.id) ?? [] })) }
    },
  }
}
