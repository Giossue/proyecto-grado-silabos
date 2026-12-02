import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { parseSettings } from "@/lib/accessibilityPreferences"
import { speak, startReading } from "@/lib/speech"

const spoken: { text: string; voice: { name: string } | null }[] = []
let voices: { name: string; lang: string; localService: boolean }[] = []

class Utterance {
  lang = ""
  voice: { name: string } | null = null
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(public text: string) {}
}

beforeEach(() => {
  spoken.length = 0
  voices = [
    { name: "red", lang: "es-ES", localService: false },
    { name: "local", lang: "es-ES", localService: true },
  ]
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance)
  vi.stubGlobal("speechSynthesis", { cancel: vi.fn(), getVoices: () => voices, speak: (item: Utterance) => spoken.push(item) })
  document.documentElement.lang = "es"
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ""
})

describe("privacidad de la lectura de texto", () => {
  it("usa solo una voz instalada en el equipo", () => {
    speak("Hola")
    expect(spoken.map((item) => item.voice?.name)).toEqual(["local"])
  })

  it("sin voz instalada en el equipo no envía el texto a ningún servicio", () => {
    voices = [{ name: "red", lang: "es-ES", localService: false }]
    speak("Texto privado")
    expect(spoken).toEqual([])
  })

  it("no lee una contraseña aunque esté visible", () => {
    document.body.innerHTML = '<label for="clave">Contraseña</label><input id="clave" type="text" data-a11y-secret="true" />'
    const input = document.querySelector("input")!
    input.value = "Secreta123"
    const stop = startReading()
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
    stop()
    expect(spoken.map((item) => item.text)).toEqual(["Contraseña"])
  })
})

describe("preferencias guardadas con valores inesperados", () => {
  it.each(['{"textSize":"toString"}', '{"textSize":{"toString":1}}', '{"textSize":["115"]}'])("usa el tamaño por defecto con %s", (raw) => {
    expect(parseSettings(raw).fontScale).toBe(1.15)
  })
})
