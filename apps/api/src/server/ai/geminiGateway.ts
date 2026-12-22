import { isRecord, type PhpRecord } from "../configuration/phpValues"
import type { AiConfig } from "./config"
import { AiContractException, AiProviderError, INVALID_KEY, postJson, UNAVAILABLE, type AiAgentGateway, type AiAgentRequest, type AiAgentStep, type AiMessage, type HttpDeps } from "./gateway"

export const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions"
const GEMINI_REVISION = "2026-05-20"
const FINISHED = ["completed", "requires_action"]
const THINKING_LEVEL = "low"

export function geminiHeaders(config: AiConfig): Record<string, string> {
  const apiKey = config.geminiApiKey.trim()
  if (apiKey === "" || /[\r\n]/.test(apiKey)) throw new AiProviderError(INVALID_KEY, "Falta configurar la clave de Gemini.")
  return { "x-goog-api-key": apiKey, "Api-Revision": GEMINI_REVISION }
}

const records = (value: unknown): PhpRecord[] => (Array.isArray(value) ? value.filter(isRecord) : [])
const wholeNumber = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : 0)
const text = (value: string): PhpRecord[] => [{ type: "text", text: value }]

function ownSteps(message: AiMessage): PhpRecord[] | null {
  if (typeof message.reasoning_content !== "string") return null
  try {
    const steps = records(JSON.parse(message.reasoning_content))
    return steps.length === 0 ? null : steps
  } catch {
    return null
  }
}

export function geminiInput(messages: AiMessage[]): PhpRecord[] {
  const names = new Map<string, string>()
  return messages.flatMap((message): PhpRecord[] => {
    const content = message.content ?? ""
    if (message.role === "tool") {
      const name = names.get(message.tool_call_id ?? "")
      return name === undefined ? [{ type: "user_input", content: text(content) }] : [{ type: "function_result", name, call_id: message.tool_call_id, result: text(content) }]
    }
    if (message.role !== "assistant") return [{ type: "user_input", content: text(content) }]
    const steps = ownSteps(message)
    if (steps === null) return content === "" ? [] : [{ type: "model_output", content: text(content) }]
    for (const step of steps) if (step.type === "function_call") names.set(String(step.id), String(step.name))
    return steps
  })
}

export function geminiPayload(config: AiConfig, request: AiAgentRequest): PhpRecord {
  return {
    model: config.geminiModel,
    store: false,
    system_instruction: request.system,
    input: geminiInput(request.messages),
    tools: request.tools.map((tool) => ({ type: "function", name: tool.name, description: tool.description, parameters: tool.parameters })),
    generation_config: { max_output_tokens: config.maxOutputTokens, thinking_level: THINKING_LEVEL, tool_choice: "any" },
  }
}

function stepOf(version: string, envelope: PhpRecord): AiAgentStep {
  if (typeof envelope.status !== "string" || !FINISHED.includes(envelope.status)) throw new AiContractException("La respuesta del proveedor quedó cortada.")
  const steps = records(envelope.steps)
  const content = steps
    .filter((step) => step.type === "model_output")
    .flatMap((step) => records(step.content))
    .map((part) => (part.type === "text" && typeof part.text === "string" ? part.text : ""))
    .join("")
    .trim()
  const toolCalls = steps.flatMap((step) => {
    if (step.type !== "function_call") return []
    if (typeof step.name !== "string" || step.name === "" || typeof step.id !== "string") throw new AiContractException("El proveedor pidió una función sin nombre.")
    return [{ id: step.id, name: step.name, arguments: isRecord(step.arguments) ? step.arguments : null, rawArguments: JSON.stringify(step.arguments ?? {}) }]
  })
  if (toolCalls.length === 0 && content === "") throw new AiContractException("El proveedor devolvió una respuesta en blanco.")
  const usage = isRecord(envelope.usage) ? envelope.usage : {}
  return {
    gatewayVersion: version,
    content: content === "" ? null : content,
    toolCalls,
    reasoning: JSON.stringify(steps),
    usage: {
      prompt: wholeNumber(usage.total_input_tokens),
      completion: wholeNumber(usage.total_output_tokens) + wholeNumber(usage.total_thought_tokens),
      cached: wholeNumber(usage.total_cached_tokens),
    },
  }
}

export function geminiGateway(config: AiConfig, deps: HttpDeps): AiAgentGateway {
  const version = () => `gemini:${config.geminiModel}`
  return {
    version,
    async step(request) {
      if (config.geminiModel === "" || config.geminiModel.length > 64) throw new AiProviderError(UNAVAILABLE, "Falta configurar un modelo de Gemini válido.")
      return stepOf(version(), await postJson(config, deps, GEMINI_ENDPOINT, geminiHeaders(config), JSON.stringify(geminiPayload(config, request))))
    },
  }
}
