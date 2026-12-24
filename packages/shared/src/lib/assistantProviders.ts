export const ASSISTANT_PROVIDERS = ["deepseek", "gemini"] as const

export type AssistantProvider = (typeof ASSISTANT_PROVIDERS)[number]

export const DEFAULT_ASSISTANT_PROVIDER: AssistantProvider = "deepseek"

export const ASSISTANT_PROVIDER_NAMES: Record<AssistantProvider, string> = { deepseek: "DeepSeek", gemini: "Gemini" }

export const ASSISTANT_REASONING_NAMES = { none: "Sin razonar", minimal: "Mínimo", low: "Bajo", medium: "Medio", high: "Alto", xhigh: "Muy alto", max: "Máximo" } as const

export type AssistantReasoning = keyof typeof ASSISTANT_REASONING_NAMES

export type TokenPrice = { input: number; cached: number; output: number; peak: number }

export type AssistantModel = { id: string; name: string; reasoning: readonly AssistantReasoning[]; usualReasoning: AssistantReasoning; price: TokenPrice }

export type AssistantChoice = { provider: AssistantProvider; model: string; reasoning: AssistantReasoning }

const DEEPSEEK_REASONING = ["none", "low", "high", "max"] as const

export const ASSISTANT_MODELS: Record<AssistantProvider, readonly [AssistantModel, ...AssistantModel[]]> = {
  deepseek: [
    { id: "deepseek-v4-pro", name: "V4 Pro", reasoning: DEEPSEEK_REASONING, usualReasoning: "high", price: { input: 0.66, cached: 0.022, output: 1.98, peak: 2 } },
    { id: "deepseek-flash", name: "Flash", reasoning: DEEPSEEK_REASONING, usualReasoning: "high", price: { input: 0.15, cached: 0.003, output: 0.6, peak: 2 } },
  ],
  gemini: [
    { id: "gemini-helium", name: "Helium", reasoning: ["minimal", "low", "medium", "high", "xhigh"], usualReasoning: "low", price: { input: 1.5, cached: 0.075, output: 7.5, peak: 1 } },
    { id: "gemini-4-neon", name: "Neon", reasoning: ["low", "medium", "high", "xhigh"], usualReasoning: "low", price: { input: 3, cached: 0.15, output: 15, peak: 1 } },
  ],
}

/** De los modelos de DeepSeek, solo este acepta archivos: lee los PDF aunque se converse con otro. */
export const DEEPSEEK_READER = "deepseek-flash"

export function assistantProviderFrom(value: unknown): AssistantProvider {
  return ASSISTANT_PROVIDERS.find((provider) => provider === value) ?? DEFAULT_ASSISTANT_PROVIDER
}

export function assistantModelFrom(provider: AssistantProvider, value: unknown): AssistantModel {
  return ASSISTANT_MODELS[provider].find(({ id }) => id === value) ?? ASSISTANT_MODELS[provider][0]
}

export function assistantChoiceFrom(given: { provider?: unknown; model?: unknown; reasoning?: unknown } = {}): AssistantChoice {
  const provider = assistantProviderFrom(given.provider)
  const model = assistantModelFrom(provider, given.model)
  return { provider, model: model.id, reasoning: model.reasoning.find((level) => level === given.reasoning) ?? model.usualReasoning }
}

export function assistantModelIds(provider?: unknown): string[] {
  const models = ASSISTANT_PROVIDERS.filter((name) => name === provider)
  return (models.length === 0 ? ASSISTANT_PROVIDERS : models).flatMap((name) => ASSISTANT_MODELS[name].map(({ id }) => id))
}

export function assistantReasoningLevels(model?: unknown): string[] {
  const known = Object.values(ASSISTANT_MODELS).flat().find(({ id }) => id === model)
  return known ? [...known.reasoning] : Object.keys(ASSISTANT_REASONING_NAMES)
}

export function assistantModelLabel(version: string): string {
  const id = version.slice(version.indexOf(":") + 1)
  if (id === "") return "Sin registro"
  if (id.includes("simulator")) return "Simulador"
  const provider = ASSISTANT_PROVIDERS.find((name) => ASSISTANT_MODELS[name].some((model) => model.id === id))
  return provider === undefined ? id : `${ASSISTANT_PROVIDER_NAMES[provider]} ${assistantModelFrom(provider, id).name}`
}
