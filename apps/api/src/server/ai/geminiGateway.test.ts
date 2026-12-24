// @vitest-environment node
import { assistantChoiceFrom, type AssistantChoice } from "@silabos/shared/lib/assistantProviders"
import { describe, expect, it } from "vitest"
import { aiConfig } from "./config"
import { AiContractException, AiProviderError, BUSY, gatewayFor, INVALID_KEY, REJECTED, type AiAgentRequest, type AiMessage } from "./gateway"

const configFor = (choice: Partial<AssistantChoice> = {}) => aiConfig({ AI_API_KEY: "clave-ds", GEMINI_API_KEY: "clave-g" }, assistantChoiceFrom({ provider: "gemini", ...choice }))
const config = configFor()
const parameters = { type: "object", properties: { mensaje: { type: "string" } }, required: ["mensaje"], additionalProperties: false }
const request = (messages: AiMessage[]): AiAgentRequest => ({ system: "Eres el asistente.", messages, tools: [{ name: "responder", description: "Termina.", parameters }], userTag: "doc-1" })
const thought = { type: "thought", signature: "firma" }
const asked = { type: "function_call", id: "c-1", name: "leer_malla", arguments: { ciclo: 0 } }
const envelope = (steps: unknown[], extra: Record<string, unknown> = {}) => Response.json({ status: "requires_action", steps, usage: { total_input_tokens: 100, total_output_tokens: 20, total_thought_tokens: 5, total_cached_tokens: 40 }, ...extra })

function gateway(...answers: (Response | Error)[]) {
  const sent: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = []
  const deps = {
    sleep: async () => undefined,
    fetch: async (url: string, init: RequestInit) => {
      sent.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) })
      const answer = answers.shift()!
      if (answer instanceof Error) throw answer
      return answer
    },
  }
  return { sent, gateway: gatewayFor(config, deps) }
}

describe("el asistente con Gemini", () => {
  it("manda las instrucciones, la conversación y las herramientas sin que Google guarde nada, y pide siempre una herramienta", async () => {
    const { sent, gateway: gemini } = gateway(envelope([thought, asked]))
    const step = await gemini.step(request([{ role: "user", content: "Hola" }, { role: "assistant", content: "Buenas." }, { role: "user", content: "¿Prerrequisito?" }]))

    expect(sent[0]).toMatchObject({
      url: "https://generativelanguage.googleapis.com/v1beta/interactions",
      headers: { "x-goog-api-key": "clave-g" },
      body: {
        model: "gemini-helium",
        store: false,
        system_instruction: "Eres el asistente.",
        input: [
          { type: "user_input", content: [{ type: "text", text: "Hola" }] },
          { type: "model_output", content: [{ type: "text", text: "Buenas." }] },
          { type: "user_input", content: [{ type: "text", text: "¿Prerrequisito?" }] },
        ],
        tools: [{ type: "function", name: "responder", description: "Termina.", parameters }],
        generation_config: { tool_choice: "any", thinking_level: "low" },
      },
    })
    expect(JSON.stringify(sent[0])).not.toContain("clave-ds")
    expect(JSON.stringify(sent[0])).not.toContain("doc-1")
    expect(step).toMatchObject({ gatewayVersion: "gemini:gemini-helium", content: null, toolCalls: [{ id: "c-1", name: "leer_malla", arguments: { ciclo: 0 } }], usage: { prompt: 100, completion: 25, cached: 40 } })
  })

  it("usa el modelo y el razonamiento que eligió Administración", async () => {
    const sent: Record<string, unknown>[] = []
    const neon = gatewayFor(configFor({ model: "gemini-4-neon", reasoning: "xhigh" }), { sleep: async () => undefined, fetch: async (_url, init) => (sent.push(JSON.parse(init.body as string)), envelope([asked])) })
    const step = await neon.step(request([{ role: "user", content: "Hola" }]))

    expect(sent[0]).toMatchObject({ model: "gemini-4-neon", generation_config: { thinking_level: "xhigh" } })
    expect(step.gatewayVersion).toBe("gemini:gemini-4-neon")
  })

  it("devuelve tal cual los pasos de Gemini, con su firma, y el resultado de cada herramienta con su nombre", async () => {
    const { sent, gateway: gemini } = gateway(envelope([thought, asked]), envelope([{ ...asked, id: "c-2", name: "responder", arguments: { mensaje: "Listo." } }]))
    const first = await gemini.step(request([{ role: "user", content: "Hola" }]))
    await gemini.step(
      request([
        { role: "user", content: "Hola" },
        { role: "assistant", content: null, tool_calls: first.toolCalls, reasoning_content: first.reasoning },
        { role: "tool", tool_call_id: "c-1", content: '{"ok":true}' },
        { role: "tool", tool_call_id: "implicita-1", content: "Falta el mensaje." },
        { role: "user", content: "Paso 2 de 8." },
      ]),
    )
    expect(sent[1].body.input).toEqual([
      { type: "user_input", content: [{ type: "text", text: "Hola" }] },
      thought,
      asked,
      { type: "function_result", name: "leer_malla", call_id: "c-1", result: [{ type: "text", text: '{"ok":true}' }] },
      { type: "user_input", content: [{ type: "text", text: "Falta el mensaje." }] },
      { type: "user_input", content: [{ type: "text", text: "Paso 2 de 8." }] },
    ])
  })

  it("toma un texto suelto como respuesta", async () => {
    const step = await gateway(envelope([{ type: "model_output", content: [{ type: "text", text: " Hola. " }] }], { status: "completed" })).gateway.step(request([{ role: "user", content: "Hola" }]))
    expect(step).toMatchObject({ content: "Hola.", toolCalls: [] })
  })

  it("trata los fallos como los de DeepSeek, sin mostrar la clave", async () => {
    const cases: [Response[], string][] = [
      [[new Response("clave-g", { status: 403 })], INVALID_KEY],
      [[1, 2, 3].map(() => new Response("", { status: 429 })), BUSY],
      [[Response.json({ error: { message: "Bad" } }, { status: 400 })], REJECTED],
    ]
    for (const [answers, reason] of cases) {
      const failed = await gateway(...answers).gateway.step(request([{ role: "user", content: "Hola" }])).catch((error: unknown) => error)
      expect(failed).toBeInstanceOf(AiProviderError)
      expect((failed as AiProviderError).reason).toBe(reason)
      expect((failed as Error).message).not.toContain("clave-g")
    }
    for (const answer of [envelope([asked], { status: "incomplete" }), envelope([thought]), envelope([{ type: "function_call", id: "x", name: "" }])]) {
      const failed = await gateway(answer).gateway.step(request([{ role: "user", content: "Hola" }])).catch((error: unknown) => error)
      expect(failed).toBeInstanceOf(AiContractException)
      expect((failed as AiContractException).usage).toEqual({ prompt: 100, completion: 25, cached: 40 })
    }
  })
})
