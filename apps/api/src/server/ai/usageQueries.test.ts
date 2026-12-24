// @vitest-environment node
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { ASSISTANT_CHAT_SORTS, ASSISTANT_SPENDING_SORTS } from "@silabos/shared/schemas/listSort"
import { SPENDING_GROUPS } from "@silabos/shared/schemas/assistantUsage"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { consumptionOfAnswer, consumptionOfSession, saveAnswerConsumption, saveDocumentConsumption, type Consumption } from "./consumption"
import { keepChatsOf, markChatsWithoutNewSyllabus } from "./sessionStore"
import type { UsageFilters } from "./usageListing"
import { assistantUsageOn } from "./usageQueries"

const ID = "a0000000-0000-4000-8000-000000000001"
const NO_FILTERS: UsageFilters = { search: null, periodId: null, facultyId: null, careerId: null, teacherId: null, state: null }
const ALL_FILTERS: UsageFilters = { search: "Redes 50 %", periodId: ID, facultyId: ID, careerId: ID, teacherId: ID, state: "silabo_reiniciado" }

function connectionString(): string | null {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  try {
    return /^DATABASE_URL=(.*)$/m.exec(readFileSync(resolve(process.cwd(), "../../.env.local"), "utf8"))?.[1]?.replace(/^["']|["']$/g, "") ?? null
  } catch {
    return null
  }
}

let client: Client | null = null

beforeAll(async () => {
  const url = connectionString()
  if (url === null) return
  const candidate = new Client({ connectionString: url, connectionTimeoutMillis: 2000 })
  try {
    await candidate.connect()
    await candidate.query("set default_transaction_read_only = on")
    client = candidate
  } catch {
    client = null
  }
})

afterAll(async () => client?.end())

function explaining(connection: Client) {
  const statements: string[] = []
  const explain = async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)
    statements.push(sql.text)
    await connection.query(`explain ${sql.text}`, sql.values as unknown[])
    return []
  }
  const db = { $queryRaw: explain, $executeRaw: explain } as unknown as Db
  return { db, usage: assistantUsageOn(db), statements }
}

describe("the queries of the use of the assistant, against the real tables", () => {
  it("are valid with every order, every group and every filter", async (context) => {
    if (client === null) return context.skip()
    const { usage, statements } = explaining(client)

    for (const filters of [NO_FILTERS, ALL_FILTERS]) {
      for (const column of ASSISTANT_CHAT_SORTS) await usage.chats(filters, 2, 20, { column, direction: "desc" })
      await usage.chats(filters, 1, 20, null)
      await usage.totals(filters)
    }
    for (const days of [null, { from: "2026-12-01", to: "2026-12-24" }]) {
      for (const group of ["uso", ...SPENDING_GROUPS] as const) for (const column of ASSISTANT_SPENDING_SORTS) await usage.spending(group, days, 1, 20, { column, direction: "asc" })
      await usage.spending("carrera", days, 1, 20, null)
      await usage.spendingTotals(days)
      for (const unit of ["day", "month"] as const) await usage.spendingSeries(days, unit)
      await usage.firstSpending(days)
    }
    await usage.options(null)
    await usage.options(ID)
    expect(await usage.chat(ID)).toBeNull()

    expect(statements.length).toBeGreaterThan(70)
    expect(statements.join("\n")).not.toContain("correo_electronico")
  })

  it("are valid too to save and read what each answer and each document consumed", async (context) => {
    if (client === null) return context.skip()
    const { db, statements } = explaining(client)
    const spent: Consumption = { use: "chat", model: "deepseek-flash", times: 1, usage: { prompt: 10, cached: 4, completion: 2 }, usd: 0.0001 }

    await saveAnswerConsumption(db, ID, [spent, { ...spent, use: "busqueda", model: null }])
    await saveAnswerConsumption(db, ID, [])
    await saveDocumentConsumption(db, { documentId: ID, careerId: null, userId: ID }, { ...spent, use: "documento" })
    expect([await consumptionOfSession(db, ID), await consumptionOfAnswer(db, ID)]).toEqual([new Map(), []])

    expect(statements.map((text) => text.trim().split(" ").slice(0, 3).join(" "))).toEqual(["delete from consumo_ia", "insert into consumo_ia", "delete from consumo_ia", "insert into consumo_ia", "select gasto.referencia_id::text as", "select uso as"])
  })

  it("keep the chats of a syllabus that goes away: they only change, nothing is deleted", async (context) => {
    if (client === null) return context.skip()
    const { db, statements } = explaining(client)

    await keepChatsOf(db, Prisma.sql`silabos.silabo_id in (${ID}::uuid)`, { state: "reiniciado", reason: "Coordinación lo reinició" })
    await markChatsWithoutNewSyllabus(db, [ID])

    expect(statements.map((text) => text.split(" set ")[0])).toEqual(["update mensajes_ia mensaje", "update sesiones_ia sesion", "update sesiones_ia sesion"])
  })
})
