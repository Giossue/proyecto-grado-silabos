import { requestInput } from "../http/input"
import { jsonError, validationError } from "../http/responses"

export type PiperSettings = { url: string; timeoutSeconds: number }
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>

type Env = Record<string, string | undefined>

export const SPEECH_TEXT_MAX = 1000
export const SPEECH_LIMIT = { name: "throttle:speech", maxAttempts: 120, decaySeconds: 60 }
export const SPEECH_UNAVAILABLE = "La lectura de texto no está disponible en este momento."

const CACHE_SIZE = 300
const RIFF = Buffer.from("RIFF")
const cache = new Map<string, Buffer>()

export function piperSettings(env: Env = process.env): PiperSettings {
  const timeout = Number.parseInt(env.PIPER_TIMEOUT ?? "15", 10)
  return { url: (env.PIPER_URL ?? "").replace(/\/+$/, ""), timeoutSeconds: Number.isNaN(timeout) ? 15 : timeout }
}

export function clearSpeechCache(): void {
  cache.clear()
}

function remembered(text: string): Buffer | undefined {
  const audio = cache.get(text)
  if (!audio) return undefined
  cache.delete(text)
  cache.set(text, audio)
  return audio
}

function remember(text: string, audio: Buffer): void {
  cache.set(text, audio)
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string)
}

async function synthesize(text: string, settings: PiperSettings, fetcher: Fetcher): Promise<Buffer | null> {
  try {
    const response = await fetcher(`${settings.url}/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(settings.timeoutSeconds * 1000),
    })
    const audio = Buffer.from(await response.arrayBuffer())
    return response.ok && audio.subarray(0, 4).equals(RIFF) ? audio : null
  } catch {
    return null
  }
}

export async function synthesizeSpeech(request: Request, settings: PiperSettings = piperSettings(), fetcher: Fetcher = fetch): Promise<Response> {
  const input = await requestInput(request)
  const text = typeof input.text === "string" ? input.text.replace(/\s+/g, " ").trim() : ""
  if (!text) return validationError({ text: ["Escriba el texto que se leerá."] })
  if (text.length > SPEECH_TEXT_MAX) return validationError({ text: [`El texto que se leerá no puede tener más de ${SPEECH_TEXT_MAX} caracteres.`] })
  if (!settings.url) return jsonError(503, SPEECH_UNAVAILABLE)
  let audio = remembered(text)
  if (!audio) {
    const fresh = await synthesize(text, settings, fetcher)
    if (!fresh) return jsonError(503, SPEECH_UNAVAILABLE)
    remember(text, fresh)
    audio = fresh
  }
  return new Response(new Uint8Array(audio), {
    headers: { "Content-Type": "audio/wav", "Content-Length": String(audio.length), "Cache-Control": "private, max-age=86400" },
  })
}
