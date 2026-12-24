"use client"

import { useGSAP } from "@gsap/react"
import { gsap } from "gsap"
import { Check, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { useAccessibility } from "@/composables/useAccessibility"
import { useMediaQuery } from "@/hooks/useMediaQuery"
import { cn } from "@/lib/utils"
import { buildTutorial, chapterAt, chapterProgress, type BuiltTutorial } from "./buildTutorial"
import { sceneTools } from "./motion"
import { SceneCaptions, SceneCursor } from "./pieces"
import { createSoundboard, type Soundboard } from "./sound"
import type { Tutorial } from "./types"

gsap.registerPlugin(useGSAP)

const COMPACT_BELOW = 560
const COLUMNS = { wide: 52, compact: 36 }
const RESIZE_WAIT = 150

const MUTED_KEY = "tutoriales-sin-sonido"

const readMuted = (): boolean => {
  try {
    return localStorage.getItem(MUTED_KEY) === "1"
  } catch {
    return false
  }
}

const saveMuted = (muted: boolean): void => {
  try {
    localStorage.setItem(MUTED_KEY, muted ? "1" : "0")
  } catch {
    return
  }
}

type Status = "idle" | "playing" | "paused" | "ended"

const ACTIONS = {
  idle: { label: "Reproducir", icon: Play },
  playing: { label: "Pausar", icon: Pause },
  paused: { label: "Continuar", icon: Play },
  ended: { label: "Repetir", icon: RotateCcw },
} as const

export default function TutorialPlayer({ tutorial }: { tutorial: Tutorial }) {
  const frame = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const bars = useRef<(HTMLSpanElement | null)[]>([])
  const built = useRef<BuiltTutorial | null>(null)
  const time = useRef(0)
  const playing = useRef(false)
  const sounds = useRef<Soundboard | null>(null)
  const [muted, setMuted] = useState(readMuted)
  const [width, setWidth] = useState(0)
  const [status, setStatus] = useState<Status>("idle")
  const [chapter, setChapter] = useState(0)
  const systemReduces = useMediaQuery("(prefers-reduced-motion: reduce)")
  const still = useAccessibility().settings.reduceEffects || systemReduces
  const compact = width > 0 && width < COMPACT_BELOW
  const { Scene } = tutorial

  useEffect(() => {
    const element = frame.current
    if (!element) return
    let waiting: ReturnType<typeof setTimeout> | undefined
    const measure = (): void => setWidth(Math.round(element.getBoundingClientRect().width))
    measure()
    const observer = new ResizeObserver(() => {
      clearTimeout(waiting)
      waiting = setTimeout(measure, RESIZE_WAIT)
    })
    observer.observe(element)
    return () => {
      clearTimeout(waiting)
      observer.disconnect()
    }
  }, [])

  useEffect(
    () => () => {
      sounds.current?.close()
      sounds.current = null
    },
    [],
  )

  const paint = (at: number, spans: BuiltTutorial["spans"]): void => {
    spans.forEach((span, index) => {
      const bar = bars.current[index]
      if (bar) bar.style.transform = `scaleX(${still ? 0 : chapterProgress(span, at)})`
    })
  }

  useGSAP(
    () => {
      if (!stage.current) return
      const next = buildTutorial(tutorial, sceneTools(stage.current, (name) => sounds.current?.play(name)))
      const { timeline, spans } = next
      built.current = next
      timeline
        .eventCallback("onUpdate", () => {
          time.current = timeline.time()
          paint(time.current, spans)
          setChapter(chapterAt(spans, time.current))
        })
        .eventCallback("onComplete", () => {
          playing.current = false
          setStatus("ended")
        })
      if (still) {
        playing.current = false
        time.current = spans[chapterAt(spans, time.current)]!.still
      }
      timeline.time(time.current, true)
      paint(time.current, spans)
      if (playing.current) timeline.play()
      return () => {
        built.current = null
      }
    },
    { scope: stage, dependencies: [tutorial, width, still], revertOnUpdate: true },
  )

  const play = (): void => {
    playing.current = true
    setStatus("playing")
    sounds.current ??= createSoundboard(muted)
    sounds.current.resume()
    built.current?.timeline.play()
  }

  const toggle = (): void => {
    const timeline = built.current?.timeline
    if (!timeline || still) return
    if (status === "playing") {
      playing.current = false
      timeline.pause()
      sounds.current?.pause()
      setStatus("paused")
      return
    }
    if (status === "ended") timeline.time(0, true)
    play()
  }

  const openChapter = (index: number): void => {
    const current = built.current
    if (!current) return
    const span = current.spans[index]!
    time.current = still ? span.still : span.start
    current.timeline.time(time.current, true)
    paint(time.current, current.spans)
    setChapter(index)
    if (!still) play()
  }

  const toggleSound = (): void => {
    setMuted(!muted)
    saveMuted(!muted)
    sounds.current?.mute(!muted)
  }

  const action = ACTIONS[still ? "idle" : status]

  return (
    <article aria-labelledby={`tutorial-${tutorial.id}`} className="@container rounded-lg border bg-card text-card-foreground">
      <div className="grid gap-x-6 gap-y-4 p-4 sm:p-6 @3xl:grid-cols-[minmax(0,max(34rem,calc((100dvh-11rem)*1.6)))_minmax(17rem,1fr)] @3xl:grid-rows-[auto_1fr]">
        <header className="flex flex-col gap-1 @3xl:col-start-2 @3xl:row-start-1">
          <h3 id={`tutorial-${tutorial.id}`} className="font-heading text-lg font-semibold">
            {tutorial.title}
          </h3>
          <p className="text-muted-foreground">{tutorial.description}</p>
        </header>

        <div className="flex min-w-0 flex-col gap-3 @3xl:col-start-1 @3xl:row-span-2 @3xl:row-start-1">
          <div ref={frame} data-tour="tutorial-stage" className="@container w-full">
            <div
              ref={stage}
              aria-hidden="true"
              data-tutorial-stage=""
              data-compact={compact ? "" : undefined}
              onClick={toggle}
              className={cn("group/stage relative isolate overflow-hidden rounded-lg border bg-sidebar text-sidebar-foreground select-none", compact ? "aspect-9/10" : "aspect-16/10", !still && "cursor-pointer")}
              style={{ fontSize: `${100 / (compact ? COLUMNS.compact : COLUMNS.wide)}cqw` }}
            >
              <span className="absolute inset-y-0 right-0 -z-10 w-full bg-[url('/grid-shape.svg')] bg-cover bg-left opacity-50" />
              <Scene />
              <SceneCaptions captions={tutorial.chapters.map((entry) => entry.caption)} />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-[1.6em]">
                <span data-part="title-play" className="flex size-[5.4em] items-center justify-center rounded-full bg-sidebar-foreground text-sidebar shadow-modal">
                  <Play className="ml-[0.3em] size-[2.4em] fill-current" />
                </span>
                <span data-part="title-text" className="px-[1em] text-center font-heading text-[2em] leading-tight font-semibold text-balance">
                  {tutorial.title}
                </span>
              </div>
              <SceneCursor />
            </div>
          </div>
          {still ? null : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={toggle}>
                <action.icon data-icon="inline-start" aria-hidden="true" />
                {action.label}
              </Button>
              <Button type="button" variant="outline" onClick={toggleSound}>
                {muted ? <VolumeX data-icon="inline-start" aria-hidden="true" /> : <Volume2 data-icon="inline-start" aria-hidden="true" />}
                {muted ? "Activar sonido" : "Silenciar"}
              </Button>
            </div>
          )}
          <p aria-live="polite" className="sr-only">
            {tutorial.chapters[chapter]!.caption}
          </p>
          {still ? <p className="text-sm text-muted-foreground">Se muestra sin animación por la preferencia de movimiento reducido</p> : null}
        </div>

        <ol aria-label="Etapas" data-tour="tutorial-chapters" className="flex flex-col gap-1 @3xl:col-start-2 @3xl:row-start-2">
          {tutorial.chapters.map((entry, index) => {
            const current = index === chapter
            const seen = index < chapter || status === "ended"
            return (
              <li key={entry.id}>
                <Button type="button" variant="ghost" size="row" aria-current={current ? "step" : undefined} className={cn("relative items-center gap-3 overflow-hidden", current && "bg-muted")} onClick={() => openChapter(index)}>
                  <span
                    aria-hidden="true"
                    className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums", current ? "border-primary bg-primary text-primary-foreground" : seen ? "border-primary text-primary" : "border-input")}
                  >
                    {seen && (!current || status === "ended") ? <Check className="size-4" /> : index + 1}
                  </span>
                  <span className={cn("min-w-0 flex-1", current && "font-medium")}>{entry.title}</span>
                  <span
                    ref={(element) => {
                      bars.current[index] = element
                    }}
                    aria-hidden="true"
                    className={cn("absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary", !current && "invisible")}
                    style={{ transform: "scaleX(0)" }}
                  />
                </Button>
              </li>
            )
          })}
        </ol>
      </div>
    </article>
  )
}
