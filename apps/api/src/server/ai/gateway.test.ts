// @vitest-environment node
import type { AssistantChoice } from "@silabos/shared/lib/assistantProviders"
import { beforeEach, describe, expect, it } from "vitest"
import { aiConfig, type AiConfig } from "./config"
import { AiContractException, AiProviderError, BUSY, gatewayFor, INVALID_KEY, NO_BALANCE, REJECTED, UNAVAILABLE, type AiAgentRequest, type AiMessage, type HttpDeps } from "./gateway"

const BETA = "https://api.deepseek.com/beta/chat/completions"

type Sent = { url: string; headers: Record<string, string>; body: string }

let choice: AssistantChoice
let sent: Sent[]
let slept: number[]
let responses: Map<string, (Response | (() => Response))[]>

beforeEach(() => {
  choice = { provider: "deepseek", model: "deepseek-flash", reasoning: "none" }
  sent = []
  slept = []
  responses = new Map()
})

function fake(url: string, ...items: (Response | (() => Response))[]): void {
  responses.set(url, items)
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
}

const http: HttpDeps = {
  fetch: async (url, init) => {
    sent.push({ url, headers: Object.fromEntries(new Headers(init.headers).entries()), body: String(init.body) })
    const queue = responses.get(url)
    if (queue === undefined || queue.length === 0) return new Response("", { status: 200 })
    const next = queue.length > 1 ? queue.shift() : queue[0]
    return typeof next === "function" ? next() : (next as Response).clone()
  },
  sleep: async (milliseconds) => {
    slept.push(milliseconds)
  },
}

function config(): AiConfig {
  return aiConfig({ AI_API_KEY: "secret-test-key" }, choice)
}

function request(messages: AiMessage[] = [{ role: "user", content: "Pedido" }]): AiAgentRequest {
  return {
    system: "Reglas",
    messages,
    tools: [{ name: "ver_campo", description: "Muestra un campo.", parameters: { type: "object", properties: { clave: { type: "string" } }, required: ["clave"], additionalProperties: false } }],
    userTag: "adm-prueba",
  }
}

function toolAnswer(name: string, args: string): Response {
  return json({
    choices: [{ message: { role: "assistant", content: null, tool_calls: [{ id: "call-1", type: "function", function: { name, arguments: args } }] }, finish_reason: "tool_calls" }],
    usage: { prompt_tokens: 1200, completion_tokens: 40, prompt_cache_hit_tokens: 1000 },
  })
}

function body(index = 0): Record<string, unknown> {
  return JSON.parse(sent[index].body) as Record<string, unknown>
}

async function providerError(reason: string): Promise<void> {
  const error = await gatewayFor(config(), http)
    .step(request())
    .then(() => null)
    .catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(AiProviderError)
  expect((error as AiProviderError).reason).toBe(reason)
}

describe("hosted AI gateway", () => {
  it("sends strict tools to the beta endpoint with a required tool and no thinking", async () => {
    fake(BETA, toolAnswer("ver_campo", '{"clave":"descripcion"}'))

    const step = await gatewayFor(config(), http).step(request())

    expect(step.gatewayVersion).toBe("deepseek:deepseek-flash")
    expect(step.toolCalls[0].name).toBe("ver_campo")
    expect(step.toolCalls[0].arguments).toEqual({ clave: "descripcion" })
    expect(step.usage).toEqual({ prompt: 1200, completion: 40, cached: 1000 })
    const data = body()
    expect(sent[0].url).toBe(BETA)
    expect(sent[0].headers.authorization).toBe("Bearer secret-test-key")
    expect(data.model).toBe("deepseek-flash")
    expect(data.tool_choice).toBe("required")
    expect(data.thinking).toEqual({ type: "disabled" })
    expect(data.user_id).toBe("adm-prueba")
    expect((data.messages as unknown[])[0]).toEqual({ role: "system", content: "Reglas" })
    const tool = (data.tools as Record<string, Record<string, unknown>>[])[0]
    expect(tool.type).toBe("function")
    expect(tool.function.name).toBe("ver_campo")
    expect(tool.function.strict).toBe(true)
    expect((tool.function.parameters as Record<string, unknown>).additionalProperties).toBe(false)
  })

  it("turns on thinking with the chosen effort, lets the model choose the tool and returns its reasoning", async () => {
    choice.reasoning = "high"
    fake(
      BETA,
      json({
        choices: [{ message: { role: "assistant", content: null, reasoning_content: "Primero leo el campo.", tool_calls: [{ id: "call-1", type: "function", function: { name: "ver_campo", arguments: "{}" } }] }, finish_reason: "tool_calls" }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
    )

    const step = await gatewayFor(config(), http).step(request())

    expect(step.reasoning).toBe("Primero leo el campo.")
    const data = body()
    expect(data.thinking).toEqual({ type: "enabled" })
    expect(data.reasoning_effort).toBe("high")
    expect(data.tool_choice).toBe("auto")
    expect(data).not.toHaveProperty("temperature")
    expect(data.max_tokens).toBe(32768)
  })

  it("sends the reasoning of earlier steps back with their assistant messages", async () => {
    choice.reasoning = "low"
    fake(BETA, toolAnswer("ver_campo", "{}"))
    const call = { id: "call-1", name: "ver_campo", arguments: {}, rawArguments: "{}" }

    await gatewayFor(config(), http).step(
      request([
        { role: "user", content: "Pedido" },
        { role: "assistant", content: null, tool_calls: [call], reasoning_content: "Pienso en el campo." },
        { role: "tool", tool_call_id: "call-1", content: "{}" },
        { role: "assistant", content: "Respuesta anterior" },
      ]),
    )

    const messages = body().messages as Record<string, unknown>[]
    expect(messages[2]).toMatchObject({ role: "assistant", reasoning_content: "Pienso en el campo." })
    expect(messages[4]).toEqual({ role: "assistant", content: "Respuesta anterior" })
  })

  it("answers the same to the same request without reasoning", async () => {
    fake(BETA, toolAnswer("ver_plantilla", "{}"))

    await gatewayFor(config(), http).step(request())

    expect(sent[0].body).toContain('"temperature":0,')
  })

  it("carries tool calls and their results in the history", async () => {
    fake(BETA, toolAnswer("responder", '{"mensaje":"Listo"}'))

    await gatewayFor(config(), http).step(
      request([
        { role: "user", content: "Pedido" },
        { role: "assistant", content: null, tool_calls: [{ id: "call-1", name: "ver_plantilla", arguments: {}, rawArguments: "{}" }] },
        { role: "tool", tool_call_id: "call-1", content: '{"secciones":[]}' },
      ]),
    )

    const messages = body().messages as unknown[]
    expect(messages[1]).toEqual({ role: "user", content: "Pedido" })
    expect(messages[2]).toEqual({ role: "assistant", content: "", tool_calls: [{ id: "call-1", type: "function", function: { name: "ver_plantilla", arguments: "{}" } }] })
    expect(messages[3]).toEqual({ role: "tool", tool_call_id: "call-1", content: '{"secciones":[]}' })
  })

  it("does not retry insufficient balance and invalid keys", async () => {
    fake(BETA, json({ error: { message: "Insufficient Balance" } }, 402), json([], 401))

    await providerError(NO_BALANCE)
    await providerError(INVALID_KEY)
    expect(sent).toHaveLength(2)
  })

  it("retries a busy provider after waiting", async () => {
    fake(BETA, json([], 429), json([], 503), toolAnswer("ver_plantilla", "{}"))

    const step = await gatewayFor(config(), http).step(request())

    expect(step.toolCalls[0].name).toBe("ver_plantilla")
    expect(sent).toHaveLength(3)
    expect(slept).toEqual([2000, 5000])
  })

  it("gives up on server errors after the retries", async () => {
    fake(BETA, json([], 503))

    await providerError(UNAVAILABLE)
    expect(sent).toHaveLength(3)
  })

  it("keeps the provider detail of a rejected request", async () => {
    fake(BETA, json({ error: { message: "Invalid tool schema" } }, 400))

    const error = (await gatewayFor(config(), http)
      .step(request())
      .catch((caught: unknown) => caught)) as AiProviderError

    expect(error).toBeInstanceOf(AiProviderError)
    expect(error.reason).toBe(REJECTED)
    expect(error.message).toContain("Invalid tool schema")
    expect(sent).toHaveLength(1)
  })

  it("breaks the contract with blank and cut answers", async () => {
    fake(
      BETA,
      json({ choices: [{ message: { content: "   " }, finish_reason: "stop" }] }),
      json({ choices: [{ message: { content: "Lista incompleta" }, finish_reason: "length" }], usage: { prompt_tokens: 900, completion_tokens: 400, prompt_cache_hit_tokens: 100 } }),
    )

    for (const [reason, usage] of [["en blanco", { prompt: 0, completion: 0, cached: 0 }], ["cortada", { prompt: 900, completion: 400, cached: 100 }]] as const) {
      const error = await gatewayFor(config(), http)
        .step(request())
        .catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(AiContractException)
      expect((error as Error).message).toContain(reason)
      expect((error as AiContractException).usage).toEqual(usage)
    }
  })

  it("refuses an answer with the provider's own marks, written as text or inside a call, and keeps what it cost", async () => {
    const usage = { prompt_tokens: 900, completion_tokens: 40, prompt_cache_hit_tokens: 100 }
    const written = [
      '<leer_campos"> <claves" string="false">["unidades"]</｜｜DSML｜｜ parameter> </｜｜DSML｜｜ invoke> </｜｜DSML｜｜ calls>',
      '<parameter name="mensaje">Según la malla, tiene un solo prerrequisito.</｜｜DSML｜｜ parameter>',
      "<ver_campo>",
      'Lo reviso. <ver_campo clave="descripcion">',
    ]
    const call = { id: "c1", function: { name: "responder", arguments: JSON.stringify({ mensaje: `Listo.</｜DSML｜parameter>` }) } }
    fake(BETA, ...written.map((content) => json({ choices: [{ message: { content }, finish_reason: "stop" }], usage })), json({ choices: [{ message: { content: "", tool_calls: [call] }, finish_reason: "tool_calls" }], usage }))

    for (let answer = 0; answer < 5; answer++) {
      const error = await gatewayFor(config(), http)
        .step(request())
        .catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(AiContractException)
      expect((error as AiContractException).usage).toEqual({ prompt: 900, completion: 40, cached: 100 })
    }
  })

  it("lets through an answer that talks about code or tags", async () => {
    const content = "En XML se escribe <parameter name=\"x\">1</parameter> y en la tabla | a | b |."
    fake(BETA, json({ choices: [{ message: { content }, finish_reason: "stop" }] }))

    expect((await gatewayFor(config(), http).step(request())).content).toBe(content)
  })

  it("counts no capacity as busy", async () => {
    fake(BETA, json({ choices: [{ message: { content: null }, finish_reason: "insufficient_system_resource" }] }))

    await providerError(BUSY)
  })

  it("keeps invalid arguments raw for the assistant", async () => {
    fake(BETA, toolAnswer("ver_campo", '{"clave":'))

    const step = await gatewayFor(config(), http).step(request())

    expect(step.toolCalls[0].arguments).toBeNull()
    expect(step.toolCalls[0].rawArguments).toBe('{"clave":')
  })
})
