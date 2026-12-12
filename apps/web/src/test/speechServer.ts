import { vi } from "vitest"

export type SpeechServer = { sent: { url: string; text: string }[]; played: string[]; paused: number; status: number }

export function stubSpeechServer(status = 200): SpeechServer {
  const server: SpeechServer = { sent: [], played: [], paused: 0, status }
  let next = 0
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    server.sent.push({ url: String(url), text: (JSON.parse(String(init.body)) as { text: string }).text })
    return server.status === 200
      ? new Response(new Blob(["RIFF"]), { status: 200, headers: { "Content-Type": "audio/wav" } })
      : Response.json({ message: "La lectura de texto no está disponible en este momento." }, { status: server.status })
  }))
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = vi.fn(() => `blob:audio-${(next += 1)}`)
    static revokeObjectURL = vi.fn()
  })
  vi.stubGlobal("Audio", class {
    onended: (() => void) | null = null
    onerror: (() => void) | null = null
    constructor(public src: string) {}
    play() {
      server.played.push(this.src)
      return Promise.resolve()
    }
    pause() {
      server.paused += 1
    }
  })
  return server
}
