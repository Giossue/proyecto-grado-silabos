import type { AssistantUse } from "@silabos/shared/lib/assistantUses"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { jsonbValue } from "../../prisma/sql"
import { institutionToday } from "../shared/clock"
import { addedUsage, roundedCost } from "./cost"
import type { AiUsage } from "./gateway"
import { PAST_SYLLABUS_SUBJECT, SYLLABUS_SUBJECT } from "./sessionStore"

export type Consumption = { use: AssistantUse; model: string | null; times: number; usage: AiUsage; usd: number }
export type StoredConsumption = { use: string; model: string | null; times: number; input: number; cached: number; output: number; usd: number }
export type DocumentOwner = { documentId: string; careerId: string | null; userId: string }

export const modelId = (version: string): string | null => version.slice(version.indexOf(":") + 1) || null

/** An answer that runs again after a crash was paid twice: what it had spent is kept and the new run is added. */
export function addedConsumption(earlier: Consumption[], spent: Consumption[]): Consumption[] {
  const total = [...earlier]
  for (const now of spent) {
    const index = total.findIndex(({ use, model }) => use === now.use && model === now.model)
    const before = total[index]
    if (before === undefined) total.push(now)
    else total[index] = { ...now, times: now.use === "chat" ? 1 : before.times + now.times, usage: addedUsage(before.usage, now.usage), usd: before.usd + now.usd }
  }
  return total
}

const COLUMNS = Prisma.raw("consumo_ia_id, uso, modelo, veces, tokens_entrada, tokens_cache, tokens_salida, costo_usd, referencia_id, usuario_id, carrera_id, periodo_academico_id, creado_en")
const SPENT = Prisma.raw("gen_random_uuid(), gasto.uso, gasto.modelo, gasto.veces, gasto.entrada, least(gasto.cache, gasto.entrada), gasto.salida, gasto.costo")

const spentRows = (spent: Consumption[]): Prisma.Sql =>
  Prisma.sql`jsonb_to_recordset(${jsonbValue(JSON.stringify(spent.map(({ use, model, times, usage, usd }) => ({ uso: use, modelo: model, veces: times, entrada: usage.prompt, cache: usage.cached, salida: usage.completion, costo: roundedCost(usd) }))))})
    as gasto(uso text, modelo text, veces integer, entrada integer, cache integer, salida integer, costo numeric)`

export async function saveAnswerConsumption(db: Pick<Db, "$executeRaw">, messageId: string, spent: Consumption[]): Promise<void> {
  await db.$executeRaw`delete from consumo_ia where referencia_id = ${messageId}::uuid`
  if (spent.length === 0) return
  await db.$executeRaw`insert into consumo_ia (${COLUMNS})
    select ${SPENT}, respuesta.mensaje_ia_id, sesion.usuario_id, carrera.carrera_id, periodo.periodo_academico_id, respuesta.creado_en
    from ${spentRows(spent)}
      inner join mensajes_ia respuesta on respuesta.mensaje_ia_id = ${messageId}::uuid
      inner join sesiones_ia sesion on sesion.sesion_ia_id = respuesta.sesion_ia_id
      left join lateral (${Prisma.raw(`${SYLLABUS_SUBJECT} where silabo.silabo_id = sesion.silabo_id union all ${PAST_SYLLABUS_SUBJECT}`)}) asunto on true
      left join carreras carrera on carrera.carrera_id = asunto.carrera_id
      left join periodos_academicos periodo on periodo.periodo_academico_id = asunto.periodo_academico_id`
}

export async function saveDocumentConsumption(db: Pick<Db, "$executeRaw">, { documentId, careerId, userId }: DocumentOwner, spent: Consumption, today = institutionToday()): Promise<void> {
  await db.$executeRaw`insert into consumo_ia (${COLUMNS})
    select ${SPENT}, ${documentId}::uuid, (select usuario_id from usuarios where usuario_id = ${userId}::uuid), (select carrera_id from carreras where carrera_id = ${careerId}::uuid),
      (select periodo_academico_id from periodos_academicos where ${today}::date between fecha_inicio_periodo and fecha_fin_periodo order by fecha_inicio_periodo desc limit 1), now()
    from ${spentRows([spent])}`
}

export async function consumptionOfAnswer(db: Db, messageId: string): Promise<Consumption[]> {
  const rows = await db.$queryRaw<(Omit<StoredConsumption, "use"> & { use: AssistantUse })[]>`select uso as use, modelo as model, veces as times, tokens_entrada as input, tokens_cache as cached, tokens_salida as output, costo_usd::float8 as usd
    from consumo_ia where referencia_id = ${messageId}::uuid`
  return rows.map(({ input, cached, output, ...row }) => ({ ...row, usage: { prompt: input, cached, completion: output } }))
}

export async function consumptionOfSessions(db: Db, sessionIds: string[]): Promise<Map<string, StoredConsumption[]>> {
  const rows = await db.$queryRaw<(StoredConsumption & { message: string })[]>`select gasto.referencia_id::text as message, gasto.uso as use, gasto.modelo as model, gasto.veces as times,
      gasto.tokens_entrada as input, gasto.tokens_cache as cached, gasto.tokens_salida as output, gasto.costo_usd::float8 as usd
    from consumo_ia gasto inner join mensajes_ia respuesta on respuesta.mensaje_ia_id = gasto.referencia_id
    where respuesta.sesion_ia_id = any(${sessionIds}::uuid[])`
  return Map.groupBy(rows, ({ message }) => message)
}
