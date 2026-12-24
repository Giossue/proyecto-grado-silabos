import type { AssistantSpendingSort, ListSort } from "@silabos/shared/schemas/listSort"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { isoText } from "../../prisma/sql"
import { institutionTimezone } from "../shared/clock"
import { consumptionOfSessions } from "./consumption"
import { PAST_SYLLABUS_SUBJECT, SYLLABUS_SUBJECT } from "./sessionStore"
import { sessionMessages } from "./teacherAssistantStore"
import type { AssistantUsageRepository, CareerRow, ConversationChat, DocumentRow, ThreadRow, UsageCareer } from "./usageByCareer"
import type { SpendingPoint, SpendingRow, SpendingScope, SpendingTotals, SpendingView } from "./usageListing"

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

const within = ({ days, careerId }: SpendingScope): Prisma.Sql =>
  Prisma.join(
    [
      Prisma.sql`true`,
      ...(days === null ? [] : [Prisma.sql`${SPENT_DAY}::date between ${days.from}::date and ${days.to}::date`]),
      ...(careerId === undefined ? [] : [Prisma.sql`consumo.carrera_id is not distinct from ${careerId}::uuid`]),
    ],
    " and ",
  )
const direction = (sort: { direction: string }): Prisma.Sql => Prisma.raw(sort.direction)

export function assistantUsageOn(db: Db): AssistantUsageRepository {
  return {
    async spending(group, scope, page, perPage, sort: ListSort<AssistantSpendingSort>) {
      const { id, name } = GROUPS[group]
      const questions = group === "uso" ? Prisma.sql`sum(consumo.veces)` : Prisma.sql`count(distinct respuesta.mensaje_ia_id)`
      const asked = group === "uso" ? Prisma.sql`true` : Prisma.sql`respuesta.mensaje_ia_id is not null`
      const grouped = Prisma.sql`select ${id} as id, ${name} as name, count(distinct sesion.sesion_ia_id)::int as chats, ${questions}::int as questions, sum(consumo.costo_usd)::float8 as usd, max(carrera.codigo_carrera) as code,
          (sum(consumo.costo_usd) filter (where ${asked}) / nullif(${questions}, 0))::float8 as average
        ${SPENT} where ${within(scope)} group by 1, 2`
      const [counted] = await db.$queryRaw<{ total: number }[]>`select count(*)::int as total from (${grouped}) grupos`
      const order = sort === null ? Prisma.sql`usd desc nulls last` : Prisma.sql`${SPENDING_ORDER[sort.column]} ${direction(sort)} nulls last`
      const items = await db.$queryRaw<SpendingRow[]>`select * from (${grouped}) grupos order by ${order}, name asc, id asc limit ${perPage} offset ${(page - 1) * perPage}`
      return { total: counted?.total ?? 0, items }
    },
    async spendingTotals(scope) {
      const [row] = await db.$queryRaw<SpendingTotals[]>`select count(distinct sesion.sesion_ia_id)::int as chats, count(distinct respuesta.mensaje_ia_id)::int as questions, count(distinct sesion.usuario_id)::int as teachers, coalesce(sum(consumo.costo_usd), 0)::float8 as usd,
          coalesce(sum(consumo.costo_usd) filter (where respuesta.mensaje_ia_id is not null), 0)::float8 as asked
        ${SPENT} where ${within(scope)}`
      return row ?? { chats: 0, questions: 0, teachers: 0, usd: 0, asked: 0 }
    },
    spendingSeries: (scope, unit) =>
      db.$queryRaw<SpendingPoint[]>`select to_char(date_trunc(${unit}, ${SPENT_DAY}), 'YYYY-MM-DD') as date, consumo.uso as use, sum(consumo.costo_usd)::float8 as usd
        from consumo_ia consumo where ${within(scope)} group by 1, 2 order by 1, 2`,
    async firstSpending(scope) {
      const [row] = await db.$queryRaw<{ date: string | null }[]>`select to_char(min(${SPENT_DAY}), 'YYYY-MM-DD') as date from consumo_ia consumo where ${within(scope)}`
      return row?.date ?? null
    },
    periods: () =>
      db.$queryRaw<{ id: string; code: string }[]>`select periodo.periodo_academico_id::text as id, periodo.codigo_periodo_academico as code from periodos_academicos periodo
        where exists (select 1 from consumo_ia consumo where consumo.periodo_academico_id = periodo.periodo_academico_id)
        order by periodo.fecha_inicio_periodo desc`,
    careers: (periodId) =>
      db.$queryRaw<CareerRow[]>`with respondido as (
          select carrera.carrera_id, count(*)::int as preguntas, count(distinct sesion.usuario_id)::int as docentes, max(respuesta.creado_en) as ultimo
          ${ANSWERS} where ${periodId === null ? Prisma.sql`true` : Prisma.sql`asunto.periodo_academico_id = ${periodId}::uuid`} group by 1
        ), gastado as (
          select carrera_id, sum(costo_usd) as costo, coalesce(sum(veces) filter (where uso = 'documento'), 0)::int as documentos, max(creado_en) as ultimo
          from consumo_ia where ${periodId === null ? Prisma.sql`true` : Prisma.sql`periodo_academico_id = ${periodId}::uuid`} group by 1
        )
        select carrera.carrera_id::text as id, carrera.codigo_carrera as code, carrera.nombre_carrera as name, facultad.nombre_facultad as faculty,
          coalesce(respondido.docentes, 0) as teachers, coalesce(respondido.preguntas, 0) as questions, coalesce(gastado.documentos, 0) as documents,
          coalesce(gastado.costo, 0)::float8 as usd, ${isoText(Prisma.raw("greatest(respondido.ultimo, gastado.ultimo)"))} as "lastAt"
        from respondido full join gastado on gastado.carrera_id = respondido.carrera_id
          left join carreras carrera on carrera.carrera_id = coalesce(respondido.carrera_id, gastado.carrera_id)
          left join facultades facultad on facultad.facultad_id = carrera.facultad_id
        order by usd desc, name asc nulls last`,
    async career(code) {
      const [row] = await db.$queryRaw<UsageCareer[]>`select carrera.carrera_id::text as id, carrera.codigo_carrera as code, carrera.nombre_carrera as name, facultad.nombre_facultad as faculty
        from carreras carrera inner join facultades facultad on facultad.facultad_id = carrera.facultad_id where lower(carrera.codigo_carrera) = lower(${code}) limit 1`
      return row ?? null
    },
    threads: (of) =>
      db.$queryRaw<ThreadRow[]>`select sesion.usuario_id::text as "teacherId", usuario.nombre_usuario as teacher, asunto.paralelo_id::text as "parallelId", asunto.periodo_academico_id::text as "periodId",
          ${PERIOD_CODE} as period, ${CAREER} as career, carrera.codigo_carrera as "careerCode", max(${SUBJECT}) as subject, max(asunto.paralelo) as parallel,
          count(*)::int as questions, sum(${Prisma.raw(COST)})::float8 as usd, ${isoText(Prisma.raw("max(respuesta.creado_en)"))} as "lastAt"
        ${ANSWERS} where ${"careerId" in of ? Prisma.sql`carrera.carrera_id = ${of.careerId}::uuid` : Prisma.sql`sesion.usuario_id = ${of.teacherId}::uuid`}
        group by 1, 2, 3, 4, 5, 6, 7 order by max(respuesta.creado_en) desc`,
    documents: (careerId) =>
      db.$queryRaw<DocumentRow[]>`select consumo.consumo_ia_id::text as id, tipo.nombre_tipo as name, usuario.nombre_usuario as person, periodo.codigo_periodo_academico as period,
          consumo.costo_usd::float8 as usd, ${isoText(Prisma.raw("consumo.creado_en"))} as "readAt"
        from consumo_ia consumo
          left join documentos_apoyo documento on documento.documento_apoyo_id = consumo.referencia_id
          left join tipos_documento_apoyo tipo on tipo.tipo_documento_apoyo_id = documento.tipo_documento_apoyo_id
          left join usuarios usuario on usuario.usuario_id = consumo.usuario_id
          left join periodos_academicos periodo on periodo.periodo_academico_id = consumo.periodo_academico_id
        where consumo.uso = 'documento' and consumo.carrera_id is not distinct from ${careerId}::uuid order by consumo.creado_en desc`,
    async teacher(id) {
      const [row] = await db.$queryRaw<{ id: string; name: string }[]>`select usuario_id::text as id, nombre_usuario as name from usuarios where usuario_id = ${id}::uuid`
      return row ?? null
    },
    async conversation(teacherId, parallelId, periodId) {
      const chats = await db.$queryRaw<Omit<ConversationChat, "messages">[]>`select sesion.sesion_ia_id::text as id, ${isoText(Prisma.raw("sesion.creado_en"))} as "startedAt", ${STATE} as state,
          sesion.silabo_anterior ->> 'motivo' as reason, ${isoText(Prisma.raw("coalesce((sesion.silabo_anterior ->> 'fecha')::timestamptz, sesion.cerrada_en)"))} as "endedAt"
        ${Prisma.raw(SCOPE)} where sesion.usuario_id = ${teacherId}::uuid and asunto.paralelo_id = ${parallelId}::uuid and asunto.periodo_academico_id = ${periodId}::uuid
          and exists (select 1 from mensajes_ia respuesta where respuesta.sesion_ia_id = sesion.sesion_ia_id)
        order by sesion.creado_en asc`
      const ids = chats.map(({ id }) => id)
      const [messages, consumption] = await Promise.all([sessionMessages(db, ids), consumptionOfSessions(db, ids)])
      const bySession = Map.groupBy(messages, ({ sessionId }) => sessionId)
      return chats.map((chat) => ({ ...chat, messages: (bySession.get(chat.id) ?? []).map((message) => ({ ...message, consumption: consumption.get(message.id) ?? [] })) }))
    },
  }
}
