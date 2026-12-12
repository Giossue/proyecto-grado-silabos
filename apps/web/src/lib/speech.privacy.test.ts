import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { parseSettings } from "@/lib/accessibilityPreferences"
import { forgetSpeechAudio, speak, startReading } from "@/lib/speech"
import { stubSpeechServer, type SpeechServer } from "@/test/speechServer"

const toastError = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: { error: toastError } }))

const browserVoice = vi.fn()
let server: SpeechServer

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  server = stubSpeechServer()
  vi.stubGlobal("speechSynthesis", { cancel: vi.fn(), getVoices: () => [{ name: "Google español", lang: "es-ES", localService: false }], speak: browserVoice })
  browserVoice.mockClear()
  toastError.mockClear()
})

afterEach(() => {
  forgetSpeechAudio()
  vi.unstubAllGlobals()
  document.body.innerHTML = ""
})

describe("privacidad de la lectura de texto", () => {
  it("manda el texto solo a la voz del servidor del sistema y nunca a una voz del navegador", async () => {
    speak("Hola")
    await settle()
    expect(server.sent).toEqual([{ url: "/api/v1/accessibility/speech", text: "Hola" }])
    expect(server.played).toEqual(["blob:audio-1"])
    expect(browserVoice).not.toHaveBeenCalled()
  })

  it("no lee una contraseña aunque esté visible", async () => {
    document.body.innerHTML = '<label for="clave">Contraseña</label><input id="clave" type="text" data-a11y-secret="true" />'
    const input = document.querySelector("input")!
    input.value = "Secreta123"
    const stop = startReading()
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
    await settle()
    stop()
    expect(server.sent.map((item) => item.text)).toEqual(["Contraseña"])
  })
})

describe("voz del servidor", () => {
  it("una frase ya leída se vuelve a oír sin pedirla otra vez", async () => {
    speak("Docentes")
    await settle()
    speak("Docentes")
    await settle()
    expect(server.sent).toHaveLength(1)
    expect(server.played).toEqual(["blob:audio-1", "blob:audio-1"])
  })

  it("si el servicio de voz no responde, avisa con un mensaje y no se queda en silencio", async () => {
    server.status = 503
    const ended = vi.fn()
    speak("Hola", ended)
    await settle()
    expect(toastError).toHaveBeenCalledWith("La lectura de texto no está disponible en este momento", { id: "speech-unavailable" })
    expect(ended).toHaveBeenCalled()
    expect(server.played).toEqual([])
  })

  it("una frase nueva detiene la anterior", async () => {
    speak("Primera")
    await settle()
    speak("Segunda")
    await settle()
    expect(server.paused).toBe(1)
    expect(server.played).toEqual(["blob:audio-1", "blob:audio-2"])
  })
})

describe("preferencias guardadas con valores inesperados", () => {
  it.each(['{"textSize":"toString"}', '{"textSize":{"toString":1}}', '{"textSize":["115"]}'])("usa el tamaño por defecto con %s", (raw) => {
    expect(parseSettings(raw).fontScale).toBe(1.15)
  })
})
