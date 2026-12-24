// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { assistantBalance } from "./balance"
import { aiConfig } from "./config"

const CONFIG = aiConfig({ AI_API_KEY: "clave-de-prueba" })
const answering = (body: unknown, status = 200) => ({ fetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) })
const info = (currency: string, total_balance: unknown) => ({ currency, total_balance, granted_balance: "0.00", topped_up_balance: "0.00" })

describe("the balance of the account of the AI", () => {
  it("is asked to DeepSeek and prefers dollars", async () => {
    const deps = answering({ is_available: true, balance_infos: [info("CNY", "110.00"), info("USD", "4.20")] })

    expect(await assistantBalance(CONFIG, deps)).toEqual({ provider: "DeepSeek", amount: 4.2, currency: "USD" })
    expect(deps.fetch.mock.calls[0]![0]).toBe("https://api.deepseek.com/user/balance")
    expect(await assistantBalance(CONFIG, answering({ balance_infos: [info("CNY", "110.00")] }))).toEqual({ provider: "DeepSeek", amount: 110, currency: "CNY" })
  })

  it("is nothing when the provider does not tell it, so the screen goes on without it", async () => {
    for (const deps of [answering({}, 401), answering("<html>"), answering({ balance_infos: [] }), answering({ balance_infos: [info("USD", "")] }), answering({ balance_infos: [info("USD", null)] }), { fetch: async () => Promise.reject(new Error("sin red")) }])
      expect(await assistantBalance(CONFIG, deps)).toBeNull()
  })

  it("is not asked without a key or with another provider", async () => {
    const deps = answering({})
    expect(await assistantBalance({ ...CONFIG, apiKey: " " }, deps)).toBeNull()
    expect(await assistantBalance({ ...CONFIG, driver: "gemini" }, deps)).toBeNull()
    expect(deps.fetch).not.toHaveBeenCalled()
  })
})
