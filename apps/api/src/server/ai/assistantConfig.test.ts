// @vitest-environment node
import { assistantChoiceFrom } from "@silabos/shared/lib/assistantProviders"
import { describe, expect, it } from "vitest"
import { aiConfig, assistantAvailable, hostedProvider, providersReady } from "./config"
import { webSearchOn } from "./webSearch"

const KEYS = { AI_API_KEY: "clave-ds", GEMINI_API_KEY: "clave-g" }
const GEMINI = assistantChoiceFrom({ provider: "gemini" })

describe("la IA que usa el asistente", () => {
  it("se puede elegir entre las que tienen su clave en el servidor", () => {
    expect(providersReady(aiConfig(KEYS))).toEqual(["deepseek", "gemini"])
    expect(providersReady(aiConfig({ ...KEYS, GEMINI_API_KEY: " " }))).toEqual(["deepseek"])
    expect(providersReady(aiConfig({ GEMINI_API_KEY: "clave-g" }))).toEqual(["gemini"])
    expect(providersReady(aiConfig({ ...KEYS, AI_DRIVER: "baseline" }))).toEqual([])
  })

  it("vale para todo el asistente y no cambia por la otra cuando le falta la clave", () => {
    const gemini = aiConfig(KEYS, GEMINI)
    expect(hostedProvider(gemini)).toBe("gemini")
    expect(assistantAvailable(gemini)).toBe(true)
    expect(assistantAvailable(aiConfig({ AI_API_KEY: "clave-ds" }, GEMINI))).toBe(false)
    expect(assistantAvailable(aiConfig({ GEMINI_API_KEY: "clave-g" }))).toBe(false)
  })

  it("toma el modelo y el razonamiento de lo que eligió Administración, y razonando tiene más margen", () => {
    expect(aiConfig(KEYS)).toMatchObject({ driver: "deepseek", model: "deepseek-flash", reasoning: "low", maxOutputTokens: 32768, maxSeconds: 240 })
    expect(aiConfig(KEYS, { provider: "deepseek", model: "deepseek-v4-pro", reasoning: "none" })).toMatchObject({ model: "deepseek-v4-pro", reasoning: "none", maxOutputTokens: 8192, maxSeconds: 120 })
    expect(aiConfig(KEYS, GEMINI)).toMatchObject({ driver: "gemini", model: "gemini-helium", reasoning: "low", maxOutputTokens: 32768, maxSeconds: 240 })
  })

  it("solo lee del servidor las claves y el tiempo de espera", () => {
    const old = { AI_DRIVER: "disabled", AI_BASE_URL: "https://otro.example", AI_MODEL: "otro", AI_TEMPLATE_MODEL: "otro", AI_REASONING_EFFORT: "none", AI_DOCUMENTS_MODEL: "otro", GEMINI_MODEL: "otro", AI_CONNECT_TIMEOUT: "1" }
    expect(aiConfig({ ...KEYS, ...old, AI_TIMEOUT: "60" })).toEqual(aiConfig({ ...KEYS, AI_TIMEOUT: "60" }))
    expect(aiConfig({ ...KEYS, AI_TIMEOUT: "60" }).timeoutSeconds).toBe(60)
    for (const value of [undefined, "", "0", "-5", "mucho", "true"]) expect(aiConfig({ ...KEYS, AI_TIMEOUT: value }).timeoutSeconds, String(value)).toBe(90)
  })

  it("con el simulador no usa ninguna", () => {
    const simulated = aiConfig({ ...KEYS, AI_DRIVER: "baseline" }, GEMINI)
    expect(simulated.driver).toBe("baseline")
    expect(hostedProvider(simulated)).toBeNull()
    expect(assistantAvailable(simulated)).toBe(true)
  })

  it("con Gemini no busca en internet, para que nada pase por DeepSeek", () => {
    expect(webSearchOn(aiConfig(KEYS), ["scielo.org"])).not.toBeNull()
    expect(webSearchOn(aiConfig(KEYS, GEMINI), ["scielo.org"])).toBeNull()
  })
})
