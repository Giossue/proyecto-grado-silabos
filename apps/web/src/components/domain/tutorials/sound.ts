import { apiFile } from "@/api/client"

export type SoundName = "key" | "pop" | "click" | "paper" | "sign" | "status" | "success"

export type PlaySound = (name: SoundName) => void

export type Soundboard = {
  play: PlaySound
  mute: (muted: boolean) => void
  resume: () => void
  pause: () => void
  /** Baja la música poco a poco hasta apagarla; `resume` la vuelve a empezar. */
  finish: () => void
  close: () => void
}

const MUTED_KEY = "silabos:tutoriales-sin-sonido"

export const readMuted = (): boolean => {
  try {
    return localStorage.getItem(MUTED_KEY) === "1"
  } catch {
    return false
  }
}

export const saveMuted = (muted: boolean): void => {
  try {
    localStorage.setItem(MUTED_KEY, muted ? "1" : "0")
  } catch {
    return
  }
}

const EFFECTS_VOLUME = 0.55

/** Grabación de cinco teclas reales, una detrás de otra; su licencia está al lado, en `teclado-licencia.txt`. */
const KEYS_FILE = "/audio/teclado.wav"
const KEY_COUNT = 5
const KEY_LENGTH = 0.2
const KEY_VOLUME = 0.9

/** El archivo está a -16 LUFS: con este volumen la música queda a unos -31, por debajo de los efectos. */
const MUSIC_VOLUME = 0.18
const MUSIC_IN = 0.8
export const MUSIC_OUT = 2
const MUSIC_ADDRESS = "/help/tutorial-music"

type Note = { from: number; to?: number; at?: number; length: number; volume: number; type?: OscillatorType }
type Breath = { from: number; to: number; length: number; volume: number; sharpness: number }

const NOTES: Partial<Record<SoundName, Note[]>> = {
  pop: [{ from: 520, to: 840, length: 0.12, volume: 0.35 }],
  click: [
    { from: 1500, to: 700, length: 0.035, volume: 0.6, type: "triangle" },
    { from: 1000, to: 500, at: 0.09, length: 0.035, volume: 0.35, type: "triangle" },
  ],
  status: [
    { from: 587, length: 0.16, volume: 0.3 },
    { from: 880, at: 0.1, length: 0.28, volume: 0.3 },
  ],
  sign: [0, 1, 2, 3, 4, 5].map((index) => ({ from: 1100 + index * 130, at: index * 0.1, length: 0.06, volume: 0.28 })),
  success: [523, 659, 784, 1047].map((from, index) => ({ from, at: index * 0.09, length: 0.7, volume: 0.3 })),
}

const BREATHS: Partial<Record<SoundName, Breath>> = {
  paper: { from: 500, to: 2400, length: 0.5, volume: 0.85, sharpness: 0.9 },
}

export const silent: Soundboard = { play: () => {}, mute: () => {}, resume: () => {}, pause: () => {}, finish: () => {}, close: () => {} }

export const createSoundboard = (muted: boolean): Soundboard => {
  if (typeof AudioContext === "undefined") return silent
  const context = new AudioContext()
  const master = context.createGain()
  master.gain.value = muted ? 0 : 1
  master.connect(context.destination)
  const output = context.createGain()
  output.gain.value = EFFECTS_VOLUME
  output.connect(master)
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const samples = noise.getChannelData(0)
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1

  const envelope = (start: number, length: number, volume: number, attack: number): GainNode => {
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
    gain.connect(output)
    return gain
  }

  const note = ({ from, to = from, at = 0, length, volume, type = "sine" }: Note): void => {
    const start = context.currentTime + at
    const source = context.createOscillator()
    source.type = type
    source.frequency.setValueAtTime(from, start)
    source.frequency.exponentialRampToValueAtTime(to, start + length)
    source.connect(envelope(start, length, volume, Math.min(length * 0.1, 0.008)))
    source.start(start)
    source.stop(start + length)
  }

  const breath = ({ from, to, length, volume, sharpness }: Breath): void => {
    const start = context.currentTime
    const source = context.createBufferSource()
    source.buffer = noise
    const filter = context.createBiquadFilter()
    filter.type = "bandpass"
    filter.Q.value = sharpness
    filter.frequency.setValueAtTime(from, start)
    filter.frequency.exponentialRampToValueAtTime(to, start + length)
    const shape = envelope(start, length, volume, 0.1)
    source.connect(filter).connect(shape)
    source.start(start, Math.random() * 0.2, length)
  }

  let keys: AudioBuffer | null = null
  let lastKey = -1

  const strike = (): void => {
    if (keys === null) return
    lastKey = (lastKey + 1 + Math.floor(Math.random() * (KEY_COUNT - 1))) % KEY_COUNT
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = keys
    source.playbackRate.value = 0.95 + Math.random() * 0.1
    gain.gain.value = KEY_VOLUME * (0.7 + Math.random() * 0.3)
    source.connect(gain).connect(output)
    source.start(context.currentTime + Math.random() * 0.015, lastKey * KEY_LENGTH, KEY_LENGTH)
  }

  const loadKeys = async (): Promise<void> => {
    const response = await fetch(KEYS_FILE)
    if (response.ok) keys = await context.decodeAudioData(await response.arrayBuffer())
  }
  void loadKeys().catch(() => undefined)

  let track: AudioBuffer | null = null
  let wanted = false
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null

  const startMusic = (): void => {
    if (!wanted || track === null || playing !== null) return
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = track
    source.loop = true
    gain.gain.setValueAtTime(0, context.currentTime)
    gain.gain.linearRampToValueAtTime(MUSIC_VOLUME, context.currentTime + MUSIC_IN)
    source.connect(gain).connect(master)
    source.start()
    playing = { source, gain }
  }

  const stopMusic = (): void => {
    wanted = false
    if (playing === null) return
    const { source, gain } = playing
    const now = context.currentTime
    playing = null
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + MUSIC_OUT)
    source.stop(now + MUSIC_OUT)
  }

  const loadMusic = async (): Promise<void> => {
    const response = await apiFile(MUSIC_ADDRESS)
    if (response.status === 204) return
    track = await context.decodeAudioData(await response.arrayBuffer())
    startMusic()
  }
  void loadMusic().catch(() => undefined)

  return {
    play: (name) => {
      if (context.state !== "running") return
      if (name === "key") strike()
      NOTES[name]?.forEach(note)
      const air = BREATHS[name]
      if (air) breath(air)
    },
    mute: (next) => master.gain.setTargetAtTime(next ? 0 : 1, context.currentTime, 0.02),
    resume: () => {
      wanted = true
      void context.resume().catch(() => undefined)
      startMusic()
    },
    pause: () => void context.suspend().catch(() => undefined),
    finish: stopMusic,
    close: () => void context.close().catch(() => undefined),
  }
}
