import { ASSISTANT_PROVIDERS, assistantChoiceFrom, type AssistantChoice, type AssistantProvider, type AssistantReasoning } from "@silabos/shared/lib/assistantProviders"

export type AiConfig = {
  driver: AssistantProvider | "baseline"
  model: string
  reasoning: AssistantReasoning
  apiKey: string
  geminiApiKey: string
  timeoutSeconds: number
  maxOutputTokens: number
  maxSteps: number
  maxSeconds: number
  maxConsecutiveErrors: number
  retryDelaysMs: number[]
  responseBytes: number
  chatMessageCharacters: number
}

type Env = Record<string, string | undefined>

const DEFAULT_TIMEOUT_SECONDS = 90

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

function seconds(value: string | boolean | null | undefined): number {
  const given = typeof value === "string" ? Number.parseInt(value, 10) : Number.NaN
  return given > 0 ? given : DEFAULT_TIMEOUT_SECONDS
}

export function aiConfig(env: Env = process.env, { provider, model, reasoning }: AssistantChoice = assistantChoiceFrom()): AiConfig {
  const thinking = reasoning !== "none"
  return {
    driver: text(envValue(env, "AI_DRIVER")).trim().toLowerCase() === "baseline" ? "baseline" : provider,
    model,
    reasoning,
    apiKey: text(envValue(env, "AI_API_KEY")),
    geminiApiKey: text(envValue(env, "GEMINI_API_KEY")),
    timeoutSeconds: seconds(envValue(env, "AI_TIMEOUT")),
    maxOutputTokens: thinking ? 32768 : 8192,
    maxSteps: 8,
    maxSeconds: thinking ? 240 : 120,
    maxConsecutiveErrors: 3,
    retryDelaysMs: [2000, 5000],
    responseBytes: thinking ? 1048576 : 262144,
    chatMessageCharacters: 4000,
  }
}

const hasKey = (config: AiConfig, provider: AssistantProvider): boolean => (provider === "gemini" ? config.geminiApiKey : config.apiKey).trim() !== ""

export function providersReady(config: AiConfig): AssistantProvider[] {
  return config.driver === "baseline" ? [] : ASSISTANT_PROVIDERS.filter((provider) => hasKey(config, provider))
}

export function hostedProvider(config: AiConfig): AssistantProvider | null {
  return config.driver !== "baseline" && hasKey(config, config.driver) ? config.driver : null
}

export function assistantAvailable(config: AiConfig): boolean {
  return config.driver === "baseline" || hostedProvider(config) !== null
}
