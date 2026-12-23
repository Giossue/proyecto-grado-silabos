import { afterEach, describe, expect, it, vi } from "vitest"
import { getDashboard } from "@/api/dashboard"
import { sessionState } from "@/state/session"
import { setupChecklistState } from "@/state/setupChecklist"

vi.mock("@/api/dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/dashboard")>()),
  getDashboard: vi.fn().mockResolvedValue({ metrics: [], setup: null, deadline: null, coordination_convocation: null }),
}))

describe("setupChecklistState", () => {
  afterEach(() => { vi.useRealTimers() })

  it("se recarga sola poco después de que una acción cambia datos, aunque acabe de cargarse", async () => {
    vi.useFakeTimers()
    sessionState.replace({ user: { id: "u1" }, active_role: { id: "r1", code: "coordinador" } } as never)
    await vi.runAllTimersAsync()
    const step = { key: "curriculum", label: "Malla", hint: "", done: true, action: null }
    vi.mocked(getDashboard).mockClear().mockResolvedValue({ metrics: [], setup: { title: "Antes de empezar", intro: "", done: 1, total: 1, started: false, ready: true, steps: [step] }, deadline: null, coordination_convocation: null })

    window.dispatchEvent(new CustomEvent("silabos:mutated"))
    window.dispatchEvent(new CustomEvent("silabos:mutated"))
    await vi.runAllTimersAsync()

    expect(getDashboard).toHaveBeenCalledOnce()
    expect(setupChecklistState.setup.value?.steps[0]?.done).toBe(true)
  })

  it("carga la lista de Coordinación sin paso de abrir: todos sus pasos son pendientes", async () => {
    vi.useFakeTimers()
    const steps = [{ key: "curriculum", label: "Malla", hint: "", done: true, action: null }, { key: "parallels", label: "Paralelos", hint: "", done: false, action: null }]
    vi.mocked(getDashboard).mockClear().mockResolvedValue({ metrics: [], setup: { title: "Pendientes", intro: "", done: 1, total: 2, started: true, ready: false, steps }, deadline: null, coordination_convocation: null })
    sessionState.replace({ user: { id: "u2" }, active_role: { id: "r2", code: "coordinador" } } as never)
    await vi.runAllTimersAsync()

    expect(setupChecklistState.startKey()).toBeNull()
    expect(setupChecklistState.start()).toBeNull()
    expect(setupChecklistState.steps().map((item) => item.key)).toEqual(["curriculum", "parallels"])
    expect(setupChecklistState.setup.value?.started).toBe(true)
  })
})
