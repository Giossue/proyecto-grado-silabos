import type { PhpRecord } from "../configuration/phpValues"
import { ANSWER } from "./assistantShared"
import type { AiConfig } from "./config"
import { gatewayFor, type AiAgentGateway, type AiAgentStep, type HttpDeps } from "./gateway"

const VERSION = "teacher-simulator-v1"
const FIRST_FIELD = /^- (\S+) \| /mu

export const SIMULATED_ANSWER = "Respuesta simulada: revisé los datos de la asignatura. Configura DeepSeek para recibir recomendaciones reales."

function simulated(index: number, name: string, args: PhpRecord): AiAgentStep {
  return {
    gatewayVersion: VERSION,
    content: null,
    toolCalls: [{ id: `simulador-${index}`, name, arguments: args, rawArguments: JSON.stringify(args) }],
    usage: { prompt: 0, completion: 0, cached: 0 },
  }
}

export const teacherBaselineGateway: AiAgentGateway = {
  version: () => VERSION,
  step: async (request) => {
    const results = request.messages.filter((message) => message.role === "tool")
    const opening = request.messages.filter((message) => message.role === "user").at(-1)?.content ?? ""
    const key = FIRST_FIELD.exec(opening)?.[1]
    if (results.length === 0 && key !== undefined) return simulated(1, "leer_campos", { claves: [key] })
    return simulated(results.length + 1, ANSWER, { mensaje: SIMULATED_ANSWER })
  },
}

export function teacherGatewayFor(config: AiConfig, deps?: HttpDeps): AiAgentGateway {
  return config.driver === "baseline" ? teacherBaselineGateway : gatewayFor(config, deps)
}
