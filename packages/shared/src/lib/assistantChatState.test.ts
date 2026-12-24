import { describe, expect, it } from "vitest"
import { CHAT_STATES, chatStateLabel, chatStateNote, chatStateTone } from "./assistantChatState"

describe("the state of a chat of the assistant", () => {
  it("has a name and a colour for everything that can happen to it", () => {
    expect(CHAT_STATES.map(chatStateLabel)).toEqual(["Abierto", "Cerrado", "Proceso cerrado", "Sílabo reiniciado", "Sílabo eliminado"])
    expect(CHAT_STATES.map(chatStateTone)).toEqual(["info", "neutral", "neutral", "warning", "danger"])
  })

  it("explains itself with the reason that was kept, or in its own words", () => {
    expect(chatStateNote("silabo_reiniciado", "cambió el docente del paralelo")).toBe("Cambió el docente del paralelo")
    expect(chatStateNote("silabo_eliminado", null)).toBe("El sílabo ya no existe")
    expect(chatStateNote("cerrado", null)).toBe("El docente empezó un chat nuevo")
  })
})
