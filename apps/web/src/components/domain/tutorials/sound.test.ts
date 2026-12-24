import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createSoundboard, MUSIC_OUT, silent } from "./sound"

type Ramp = { value: number; at: number }
const sources: { loop: boolean; buffer: unknown; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = []
const gains: { ramps: Ramp[] }[] = []
const chain = <T extends object>(node: T): T & { connect: (next: unknown) => unknown } => Object.assign(node, { connect: (next: unknown) => next })

class FakeContext {
  state = "running"
  currentTime = 0
  sampleRate = 10
  destination = {}
  createGain() {
    const ramps: Ramp[] = []
    gains.push({ ramps })
    return chain({
      gain: { value: 1, setValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: (value: number, at: number) => ramps.push({ value, at }) },
    })
  }
  createOscillator = () => chain({ type: "", frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, start: vi.fn(), stop: vi.fn() })
  createBiquadFilter = () => chain({ type: "", Q: { value: 0 }, frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } })
  createBuffer = () => ({ getChannelData: () => new Float32Array(10) })
  createBufferSource() {
    const source = chain({ loop: false, buffer: null as unknown, start: vi.fn(), stop: vi.fn() })
    sources.push(source)
    return source
  }
  decodeAudioData = async () => ({ music: true })
  resume = async () => undefined
  suspend = async () => undefined
  close = async () => undefined
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

describe("música de los tutoriales", () => {
  beforeEach(() => {
    sources.length = 0
    gains.length = 0
    vi.stubGlobal("AudioContext", FakeContext)
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new ArrayBuffer(8))))
  })
  afterEach(() => vi.unstubAllGlobals())

  it("empieza al reproducir, una sola vez aunque se pida de nuevo, y se repite si el tutorial dura más", async () => {
    const sounds = createSoundboard(false)
    await settle()
    expect(sources).toHaveLength(0)

    sounds.resume()
    sounds.resume()
    expect(sources).toHaveLength(1)
    expect(sources[0]!.loop).toBe(true)
    expect(sources[0]!.start).toHaveBeenCalledOnce()
  })

  it("si se reproduce antes de que cargue, entra cuando está lista", async () => {
    createSoundboard(false).resume()
    expect(sources).toHaveLength(0)
    await settle()
    expect(sources).toHaveLength(1)
  })

  it("al terminar baja hasta apagarse, y al repetir vuelve a empezar", async () => {
    const sounds = createSoundboard(false)
    sounds.resume()
    await settle()
    sounds.finish()
    sounds.finish()
    expect(gains.at(-1)!.ramps.at(-1)).toEqual({ value: 0, at: MUSIC_OUT })
    expect(sources[0]!.stop).toHaveBeenCalledOnce()

    sounds.resume()
    expect(sources).toHaveLength(2)
  })

  it("sin el archivo, el tutorial sigue con sus efectos y sin música", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })))
    const sounds = createSoundboard(false)
    sounds.resume()
    await settle()
    expect(sources).toHaveLength(0)
    sounds.play("key")
    expect(sources.map((source) => source.loop)).toEqual([false])
  })

  it("sin Web Audio no hace nada", () => {
    vi.stubGlobal("AudioContext", undefined)
    expect(createSoundboard(false)).toBe(silent)
  })
})
