// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import { clearSpeechCache, piperSettings, SPEECH_TEXT_MAX, synthesizeSpeech } from "./speech"

const settings = { url: "http://piper.test", timeoutSeconds: 15 }
const wav = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(40, 1)])

const post = (body: unknown) => new Request("http://api.test/api/v1/accessibility/speech", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) })

const piper = (reply: () => Response | Promise<Response>) => {
  const calls: { url: string; body: unknown; method: string | undefined }[] = []
  const fetcher = async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method, body: JSON.parse(String(init.body)) })
    return reply()
  }
  return { calls, fetcher }
}

beforeEach(() => clearSpeechCache())

describe("lectura de texto con Piper", () => {
  it("manda la frase a Piper y devuelve su audio WAV", async () => {
    const { calls, fetcher } = piper(() => new Response(wav, { status: 200, headers: { "Content-Type": "audio/wav" } }))
    const response = await synthesizeSpeech(post({ text: "  Quedan 19 días\n para enviar  " }), settings, fetcher)

    expect(calls).toEqual([{ url: "http://piper.test/synthesize", method: "POST", body: { text: "Quedan 19 días para enviar" } }])
    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Type")).toBe("audio/wav")
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=86400")
    expect(Buffer.from(await response.arrayBuffer()).equals(wav)).toBe(true)
  })

  it("una frase ya leída no se vuelve a pedir a Piper", async () => {
    const { calls, fetcher } = piper(() => new Response(wav, { status: 200 }))
    await synthesizeSpeech(post({ text: "Docentes" }), settings, fetcher)
    const again = await synthesizeSpeech(post({ text: "Docentes" }), settings, fetcher)

    expect(calls).toHaveLength(1)
    expect(Buffer.from(await again.arrayBuffer()).equals(wav)).toBe(true)
  })

  it("pide el texto y no acepta uno muy largo", async () => {
    const { calls, fetcher } = piper(() => new Response(wav))
    const empty = await synthesizeSpeech(post({ text: "   " }), settings, fetcher)
    const long = await synthesizeSpeech(post({ text: "a".repeat(SPEECH_TEXT_MAX + 1) }), settings, fetcher)

    expect(empty.status).toBe(422)
    expect(await empty.json()).toEqual({ message: "Escriba el texto que se leerá.", errors: { text: ["Escriba el texto que se leerá."] } })
    expect(long.status).toBe(422)
    expect(await long.json()).toEqual({ message: "El texto que se leerá no puede tener más de 1000 caracteres.", errors: { text: ["El texto que se leerá no puede tener más de 1000 caracteres."] } })
    expect(calls).toHaveLength(0)
  })

  it("si Piper no está configurado, falla o no devuelve audio, responde 503 con un mensaje claro", async () => {
    const message = { message: "La lectura de texto no está disponible en este momento." }
    const off = await synthesizeSpeech(post({ text: "Hola" }), { url: "", timeoutSeconds: 15 }, piper(() => new Response(wav)).fetcher)
    const down = await synthesizeSpeech(post({ text: "Hola" }), settings, async () => {
      throw new TypeError("fetch failed")
    })
    const broken = await synthesizeSpeech(post({ text: "Hola" }), settings, piper(() => new Response("error", { status: 500 })).fetcher)
    const notAudio = await synthesizeSpeech(post({ text: "Hola" }), settings, piper(() => new Response("<html>", { status: 200 })).fetcher)

    for (const response of [off, down, broken, notAudio]) {
      expect(response.status).toBe(503)
      expect(await response.json()).toEqual(message)
    }
  })

  it("lee la dirección y el tiempo de espera del entorno", () => {
    expect(piperSettings({ PIPER_URL: "http://127.0.0.1:3030/" })).toEqual({ url: "http://127.0.0.1:3030", timeoutSeconds: 15 })
    expect(piperSettings({ PIPER_URL: "http://piper:5000", PIPER_TIMEOUT: "5" })).toEqual({ url: "http://piper:5000", timeoutSeconds: 5 })
    expect(piperSettings({})).toEqual({ url: "", timeoutSeconds: 15 })
  })
})
