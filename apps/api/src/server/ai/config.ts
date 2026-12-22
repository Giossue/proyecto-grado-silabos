import { ASSISTANT_PROVIDERS, type AssistantProvider } from "@silabos/shared/lib/assistantProviders"

export type AiConfig = {
  driver: string
  baseUrl: string
  model: string
  apiKey: string
  documentsModel: string
  geminiApiKey: string
  geminiModel: string
  connectTimeoutSeconds: number
  timeoutSeconds: number
  templateModel: string
  strictTools: boolean
  temperature: number | null
  /** DeepSeek thinking mode: "none" keeps it off; "low", "high" or "max" turn it on with that effort. */
  reasoningEffort: ReasoningEffort
  maxOutputTokens: number
  maxSteps: number
  maxSeconds: number
  maxConsecutiveErrors: number
  retryDelaysMs: number[]
  responseBytes: number
  chatMessageCharacters: number
}

export type ReasoningEffort = "none" | "low" | "high" | "max"

const EFFORTS: ReasoningEffort[] = ["none", "low", "high", "max"]

type Env = Record<string, string | undefined>

function envValue(env: Env, name: string): string | boolean | null | undefined {
  const raw = env[name]
  if (raw === undefined) return undefined
  const lowered = raw.toLowerCase()
  if (lowered === "true" || lowered === "(true)") return true
  if (lowered === "false" || lowered === "(false)") return false
  if (lowered === "empty" || lowered === "(empty)") return ""
  if (lowered === "null" || lowered === "(null)") return null
  const quoted = /^"([\s\S]*)"$/.exec(raw) ?? /^'([\s\S]*)'$/.exec(raw)
  return quoted ? quoted[1] : raw
}

function text(value: string | boolean | null | undefined): string {
  if (value === true) return "1"
  if (value === false || value === null || value === undefined) return ""
  return value
}

function integer(value: string | boolean | null | undefined, fallback: number): number {
  if (value === undefined) return fallback
  if (typeof value === "boolean") return value ? 1 : 0
  if (value === null) return 0
  const match = /^[ \t\n\r\v\f]*([+-]?\d+)/.exec(value)
  return match ? Number.parseInt(match[1], 10) : 0
}

function phpBool(value: string | boolean | null | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback
  if (typeof value === "boolean") return value
  if (value === null) return false
  return value !== "" && value !== "0"
}

const NUMERIC = /^[ \t\n\r\v\f]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?[ \t\n\r\v\f]*$/

function temperature(value: string | boolean | null | undefined): number | null {
  if (value === undefined) return 0
  if (typeof value !== "string" || !NUMERIC.test(value)) return null
  return Number(value.trim())
}

function reasoningEffort(value: string | boolean | null | undefined): ReasoningEffort {
  const given = typeof value === "string" ? value.trim().toLowerCase() : ""
  return EFFORTS.find((effort) => effort === given) ?? "none"
}

export const thinks = (config: Pick<AiConfig, "reasoningEffort">): boolean => config.reasoningEffort !== "none"

export function aiConfig(env: Env = process.env): AiConfig {
  const effort = reasoningEffort(envValue(env, "AI_REASONING_EFFORT"))
  const thinking = effort !== "none"
  return {
    driver: text(envValue(env, "AI_DRIVER") ?? "disabled"),
    baseUrl: text(envValue(env, "AI_BASE_URL")),
    model: text(envValue(env, "AI_MODEL")),
    apiKey: text(envValue(env, "AI_API_KEY")),
    documentsModel: text(envValue(env, "AI_DOCUMENTS_MODEL")).trim() || "deepseek-flash",
    geminiApiKey: text(envValue(env, "GEMINI_API_KEY")),
    geminiModel: text(envValue(env, "GEMINI_MODEL")).trim() || "gemini-helium",
    connectTimeoutSeconds: integer(envValue(env, "AI_CONNECT_TIMEOUT"), 2),
    timeoutSeconds: integer(envValue(env, "AI_TIMEOUT"), 20),
    templateModel: text(envValue(env, "AI_TEMPLATE_MODEL")),
    strictTools: phpBool(envValue(env, "AI_TOOLS_STRICT"), true),
    temperature: temperature(envValue(env, "AI_TEMPERATURE")),
    reasoningEffort: effort,
    maxOutputTokens: thinking ? 32768 : 8192,
    maxSteps: 8,
    maxSeconds: thinking ? 240 : 120,
    maxConsecutiveErrors: 3,
    retryDelaysMs: [2000, 5000],
    responseBytes: thinking ? 1048576 : 262144,
    chatMessageCharacters: 4000,
  }
}

function filled(value: string): boolean {
  return value.trim() !== ""
}

const driverOf = (config: AiConfig): string => config.driver.trim().toLowerCase()

const READY: Record<AssistantProvider, (config: AiConfig) => boolean> = {
  deepseek: (config) => driverOf(config) === "deepseek" && filled(config.baseUrl) && filled(config.templateModel || config.model) && filled(config.apiKey),
  gemini: (config) => driverOf(config) !== "baseline" && filled(config.geminiApiKey),
}

export function providersReady(config: AiConfig): AssistantProvider[] {
  return ASSISTANT_PROVIDERS.filter((provider) => READY[provider](config))
}

export function withProvider(config: AiConfig, provider: AssistantProvider): AiConfig {
  return provider === "gemini" && driverOf(config) !== "baseline" ? { ...config, driver: "gemini" } : config
}

export function hostedProvider(config: AiConfig): AssistantProvider | null {
  const driver = driverOf(config)
  return ASSISTANT_PROVIDERS.find((provider) => provider === driver && READY[provider](config)) ?? null
}

export function assistantAvailable(config: AiConfig): boolean {
  return driverOf(config) === "baseline" || hostedProvider(config) !== null
}
