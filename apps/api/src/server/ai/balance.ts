import { isRecord } from "../configuration/phpValues"
import type { AiConfig } from "./config"
import type { AssistantUsageRepository } from "./usageListing"
import { DEEPSEEK_API, defaultHttpDeps, type HttpDeps } from "./gateway"

export type AssistantBalance = { provider: string; amount: number; currency: string }

const SECONDS = 5

const RECENT_DAYS = 30
const DAY = 86_400_000

/** How many whole days the balance lasts at the pace of the last month; `null` when nothing was spent or it is not in dollars. */
export async function balanceDays({ amount, currency }: AssistantBalance, usage: Pick<AssistantUsageRepository, "firstSpending" | "spendingTotals">, today: string): Promise<number | null> {
  if (currency !== "USD") return null
  const days = { from: new Date(Date.parse(today) - (RECENT_DAYS - 1) * DAY).toISOString().slice(0, 10), to: today }
  const [first, { usd }] = await Promise.all([usage.firstSpending(days), usage.spendingTotals(days)])
  if (first === null || usd <= 0) return null
  const elapsed = Math.round((Date.parse(today) - Date.parse(first)) / DAY) + 1
  return Math.floor(Math.max(0, amount) / (usd / elapsed))
}

export async function assistantBalance(config: AiConfig, deps: Pick<HttpDeps, "fetch"> = defaultHttpDeps): Promise<AssistantBalance | null> {
  const apiKey = config.apiKey.trim()
  if (config.driver !== "deepseek" || apiKey === "" || /[\r\n]/.test(apiKey)) return null
  try {
    const response = await deps.fetch(`${DEEPSEEK_API}/user/balance`, { headers: { Accept: "application/json", Authorization: `Bearer ${apiKey}` }, redirect: "manual", signal: AbortSignal.timeout(SECONDS * 1000) })
    if (response.status !== 200) return null
    const answer: unknown = await response.json()
    const entries = isRecord(answer) && Array.isArray(answer.balance_infos) ? answer.balance_infos.filter(isRecord) : []
    const entry = entries.find(({ currency }) => currency === "USD") ?? entries[0]
    const amount = typeof entry?.total_balance === "string" && entry.total_balance.trim() !== "" ? Number(entry.total_balance) : Number.NaN
    return typeof entry?.currency === "string" && Number.isFinite(amount) ? { provider: "DeepSeek", amount, currency: entry.currency } : null
  } catch {
    return null
  }
}
