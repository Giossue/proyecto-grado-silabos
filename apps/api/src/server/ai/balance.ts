import { isRecord } from "../configuration/phpValues"
import type { AiConfig } from "./config"
import { DEEPSEEK_API, defaultHttpDeps, type HttpDeps } from "./gateway"

export type AssistantBalance = { provider: string; amount: number; currency: string }

const SECONDS = 5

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
