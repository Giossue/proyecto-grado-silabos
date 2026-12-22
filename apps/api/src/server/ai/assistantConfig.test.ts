// @vitest-environment node
import { describe, expect, it } from "vitest"
import { aiConfig, assistantAvailable, hostedProvider, providersReady, withProvider } from "./config"
import { webSearchOn } from "./webSearch"

const ENV = { AI_DRIVER: "deepseek", AI_BASE_URL: "https://api.deepseek.com", AI_MODEL: "deepseek-v4-pro", AI_API_KEY: "clave-ds", GEMINI_API_KEY: "clave-g" }

describe("la IA que usa el asistente", () => {
  it("se puede elegir entre las que tienen su clave en el servidor", () => {
    expect(providersReady(aiConfig(ENV))).toEqual(["deepseek", "gemini"])
    expect(providersReady(aiConfig({ ...ENV, GEMINI_API_KEY: "" }))).toEqual(["deepseek"])
    expect(providersReady(aiConfig({ GEMINI_API_KEY: "clave-g" }))).toEqual(["gemini"])
    expect(providersReady(aiConfig({ ...ENV, AI_DRIVER: "baseline" }))).toEqual([])
  })

  it("vale para todo el asistente y no cambia por la otra cuando le falta la clave", () => {
    const gemini = withProvider(aiConfig(ENV), "gemini")
    expect(hostedProvider(gemini)).toBe("gemini")
    expect(assistantAvailable(gemini)).toBe(true)
    expect(assistantAvailable(withProvider(aiConfig({ ...ENV, GEMINI_API_KEY: "" }), "gemini"))).toBe(false)
    expect(assistantAvailable(withProvider(aiConfig({ GEMINI_API_KEY: "clave-g" }), "deepseek"))).toBe(false)
  })

  it("con el simulador no usa ninguna", () => {
    const simulated = withProvider(aiConfig({ ...ENV, AI_DRIVER: "baseline" }), "gemini")
    expect(simulated.driver).toBe("baseline")
    expect(hostedProvider(simulated)).toBeNull()
    expect(assistantAvailable(simulated)).toBe(true)
  })

  it("con Gemini no busca en internet, para que nada pase por DeepSeek", () => {
    expect(webSearchOn(aiConfig(ENV), ["scielo.org"])).not.toBeNull()
    expect(webSearchOn(withProvider(aiConfig(ENV), "gemini"), ["scielo.org"])).toBeNull()
  })
})
