// @vitest-environment node
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { ASSISTANT_SPENDING_SORTS } from "@silabos/shared/schemas/listSort"
import { SPENDING_GROUPS } from "@silabos/shared/schemas/assistantUsage"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { consumptionOfAnswer, consumptionOfSessions, saveAnswerConsumption, saveDocumentConsumption, type Consumption } from "./consumption"
import { keepChatsOf, markChatsWithoutNewSyllabus } from "./sessionStore"
import { sessionMessages } from "./teacherAssistantStore"
import type { SpendingScope } from "./usageListing"
import { assistantUsageOn } from "./usageQueries"

const ID = "a0000000-0000-4000-8000-000000000001"
const DAYS = { from: "2026-12-01", to: "2026-12-24" }
const SCOPES: SpendingScope[] = [{ days: null }, { days: DAYS }, { days: DAYS, careerId: ID }, { days: null, careerId: null }]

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
  it("are valid with every order, every group, one career or all of them", async (context) => {
    if (client === null) return context.skip()
    const { db, usage, statements } = explaining(client)

    for (const scope of SCOPES) {
      for (const group of ["uso", ...SPENDING_GROUPS] as const) for (const column of ASSISTANT_SPENDING_SORTS) await usage.spending(group, scope, 1, 20, { column, direction: "asc" })
      await usage.spending("carrera", scope, 1, 20, null)
      await usage.spendingTotals(scope)
      for (const unit of ["day", "month"] as const) await usage.spendingSeries(scope, unit)
      await usage.firstSpending(scope)
    }
    await usage.periods()
    for (const id of [null, ID]) {
      await usage.careers(id)
      await usage.documents(id)
    }
    for (const of of [{ careerId: ID }, { teacherId: ID }]) await usage.threads(of)
    await sessionMessages(db, [ID])
    expect([await usage.career("SW"), await usage.teacher(ID), await usage.conversation(ID, ID, ID)]).toEqual([null, null, []])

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
    expect([await consumptionOfSessions(db, [ID]), await consumptionOfAnswer(db, ID)]).toEqual([new Map(), []])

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
