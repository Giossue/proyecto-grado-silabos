import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { registerPendingWork, settlePendingWork } from "@/lib/pendingWork"

describe("guardar antes de cambiar de rol o cerrar sesión", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it("responde lo que diga la pantalla, y que sí cuando no hay nada pendiente", async () => {
    expect(await settlePendingWork()).toBe(true)
    const release = registerPendingWork(async () => false)
    expect(await settlePendingWork()).toBe(false)
    release()
    expect(await settlePendingWork()).toBe(true)
  })

  it("si el servidor no contesta, sigue a los 8 segundos como no guardado", async () => {
    const release = registerPendingWork(() => new Promise(() => undefined))
    const settled = vi.fn()
    void settlePendingWork().then(settled)
    await vi.advanceTimersByTimeAsync(7_900)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(settled).toHaveBeenCalledWith(false)
    release()
  })
})
