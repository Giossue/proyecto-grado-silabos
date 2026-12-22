export const ASSISTANT_PROVIDERS = ["deepseek", "gemini"] as const

export type AssistantProvider = (typeof ASSISTANT_PROVIDERS)[number]

export const DEFAULT_ASSISTANT_PROVIDER: AssistantProvider = "deepseek"

export const ASSISTANT_PROVIDER_NAMES: Record<AssistantProvider, string> = { deepseek: "DeepSeek", gemini: "Gemini" }

export function assistantProviderFrom(value: unknown): AssistantProvider {
  return ASSISTANT_PROVIDERS.find((provider) => provider === value) ?? DEFAULT_ASSISTANT_PROVIDER
}
