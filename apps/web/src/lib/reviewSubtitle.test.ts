import { describe, expect, it } from "vitest"
import { stateAndSentLines } from "@/lib/reviewSubtitle"

describe("stateAndSentLines", () => {
  it("pone el estado en una línea y cuándo se envió debajo", () => {
    const lines = stateAndSentLines({ status: "en_biblioteca", sentAt: "2026-09-16T15:05:00Z" })
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe("Estado: En biblioteca")
    expect(lines[1]).toMatch(/^Enviado el .*2026.*:/)
  })

  it("junto al estado dice si el proceso limita lo que se puede hacer", () => {
    expect(stateAndSentLines({ status: "en_coordinacion", availability: "en_pausa" })).toEqual(["Estado: En coordinación · En pausa"])
    expect(stateAndSentLines({ status: "borrador", availability: "cerrado" })).toEqual(["Estado: Borrador · Proceso cerrado"])
    expect(stateAndSentLines({ status: "borrador", availability: "plazo_vencido" })).toEqual(["Estado: Borrador · Plazo vencido"])
    expect(stateAndSentLines({ status: "borrador", availability: "disponible" })).toEqual(["Estado: Borrador"])
  })

  it("avisa a quien le toca actuar", () => {
    expect(stateAndSentLines({ status: "en_coordinacion", pendingForMe: true })).toEqual(["Estado: En coordinación · Pendiente de usted"])
    expect(stateAndSentLines({ status: "en_coordinacion", pendingForMe: false })).toEqual(["Estado: En coordinación"])
  })

  it("omite lo que no hay y deja las notas al final de la primera línea", () => {
    expect(stateAndSentLines({ status: "borrador" })).toEqual(["Estado: Borrador"])
    expect(stateAndSentLines({ status: null })).toEqual([])
    expect(stateAndSentLines({ status: "en_coordinacion", notes: ["Corrección solicitada por biblioteca"] })).toEqual([
      "Estado: En coordinación · Corrección solicitada por biblioteca",
    ])
  })
})
