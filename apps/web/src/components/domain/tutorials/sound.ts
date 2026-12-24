export type SoundName = "key" | "pop" | "click" | "paper" | "sign" | "status" | "success"

export type PlaySound = (name: SoundName) => void

export type Soundboard = { play: PlaySound; mute: (muted: boolean) => void; resume: () => void; pause: () => void; close: () => void }

const VOLUME = 0.35

type Note = { from: number; to?: number; at?: number; length: number; volume: number; type?: OscillatorType }
type Breath = { from: number; to: number; length: number; volume: number; sharpness: number; tremor?: number }

const NOTES: Partial<Record<SoundName, Note[]>> = {
  key: [{ from: 320, to: 140, length: 0.05, volume: 0.45, type: "triangle" }],
  pop: [{ from: 520, to: 840, length: 0.12, volume: 0.35 }],
  click: [
    { from: 1500, to: 700, length: 0.035, volume: 0.6, type: "triangle" },
    { from: 1000, to: 500, at: 0.09, length: 0.035, volume: 0.35, type: "triangle" },
  ],
  status: [
    { from: 587, length: 0.16, volume: 0.3 },
    { from: 880, at: 0.1, length: 0.28, volume: 0.3 },
  ],
  success: [523, 659, 784, 1047].map((from, index) => ({ from, at: index * 0.09, length: 0.7, volume: 0.3 })),
}

const BREATHS: Partial<Record<SoundName, Breath>> = {
  key: { from: 3200, to: 1800, length: 0.045, volume: 1.1, sharpness: 0.8 },
  paper: { from: 500, to: 2400, length: 0.5, volume: 0.85, sharpness: 0.9 },
  sign: { from: 2600, to: 3600, length: 0.8, volume: 0.75, sharpness: 2.5, tremor: 9 },
}

const silent: Soundboard = { play: () => {}, mute: () => {}, resume: () => {}, pause: () => {}, close: () => {} }

export const createSoundboard = (muted: boolean): Soundboard => {
  if (typeof AudioContext === "undefined") return silent
  const context = new AudioContext()
  const output = context.createGain()
  output.gain.value = muted ? 0 : VOLUME
  output.connect(context.destination)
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

  const breath = ({ from, to, length, volume, sharpness, tremor }: Breath): void => {
    const start = context.currentTime
    const source = context.createBufferSource()
    source.buffer = noise
    const filter = context.createBiquadFilter()
    filter.type = "bandpass"
    filter.Q.value = sharpness
    filter.frequency.setValueAtTime(from, start)
    filter.frequency.exponentialRampToValueAtTime(to, start + length)
    const shape = envelope(start, length, volume, length < 0.1 ? 0.002 : 0.1)
    source.connect(filter)
    if (tremor) {
      const strokes = context.createGain()
      strokes.gain.value = 0.5
      const hand = context.createOscillator()
      const depth = context.createGain()
      hand.frequency.value = tremor
      depth.gain.value = 0.5
      hand.connect(depth).connect(strokes.gain)
      hand.start(start)
      hand.stop(start + length)
      filter.connect(strokes).connect(shape)
    } else {
      filter.connect(shape)
    }
    source.start(start, Math.random() * 0.2, length)
  }

  return {
    play: (name) => {
      if (context.state !== "running") return
      NOTES[name]?.forEach(note)
      const air = BREATHS[name]
      if (air) breath(air)
    },
    mute: (next) => output.gain.setTargetAtTime(next ? 0 : VOLUME, context.currentTime, 0.02),
    resume: () => void context.resume().catch(() => undefined),
    pause: () => void context.suspend().catch(() => undefined),
    close: () => void context.close().catch(() => undefined),
  }
}
