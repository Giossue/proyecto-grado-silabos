import { gsap } from "gsap"
import type { PlaySound } from "./sound"

export type SceneTools = {
  stage: HTMLElement
  em: (amount: number) => number
  part: (name: string) => HTMLElement
  parts: (name: string) => HTMLElement[]
  sound: PlaySound
}

export const sceneTools = (stage: HTMLElement, sound: PlaySound = () => {}): SceneTools => {
  const size = Number.parseFloat(getComputedStyle(stage).fontSize) || 16
  const parts = (name: string): HTMLElement[] => [...stage.querySelectorAll<HTMLElement>(`[data-part="${name}"]`)]
  return {
    stage,
    sound,
    em: (amount) => amount * size,
    parts,
    part: (name) => {
      const found = parts(name)[0]
      if (!found) throw new Error(`La escena no tiene la pieza «${name}»`)
      return found
    },
  }
}

type Point = { x: number; y: number }

export const centerOf = (stage: HTMLElement, element: HTMLElement): Point => {
  let x = element.offsetWidth / 2
  let y = element.offsetHeight / 2
  let current: HTMLElement | null = element
  while (current && current !== stage) {
    x += current.offsetLeft
    y += current.offsetTop
    current = current.offsetParent as HTMLElement | null
  }
  return { x, y }
}

export const appear = (targets: gsap.TweenTarget, vars: gsap.TweenVars = {}): gsap.core.Tween =>
  gsap.fromTo(targets, { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: "back.out(1.8)", ...vars })

/** Pausas entre teclas, desiguales como al escribir a mano: unas nueve por segundo, aunque aparezcan más letras. */
const KEY_GAPS = [0.11, 0.09, 0.14, 0.1, 0.12, 0.09, 0.16]

const strokeTimes = (duration: number): number[] => {
  const times: number[] = []
  for (let at = 0.02; at < duration - 0.05; at += KEY_GAPS[(times.length - 1) % KEY_GAPS.length]!) times.push(at)
  return times
}

export const typeLines = (tools: SceneTools, lines: HTMLElement[], secondsPerLine = 0.9): gsap.core.Timeline => {
  const timeline = gsap.timeline()
  for (const line of lines) {
    const letters = Math.max(line.textContent?.length ?? 0, 1)
    const times = strokeTimes(secondsPerLine)
    let typed = 0
    timeline.fromTo(
      line,
      { clipPath: "inset(0 100% 0 0)" },
      {
        clipPath: "inset(0 0% 0 0)",
        duration: secondsPerLine,
        ease: `steps(${letters})`,
        onUpdate() {
          const strokes = times.filter((at) => at <= this.time()).length
          if (strokes > typed) tools.sound("key")
          typed = strokes
        },
      },
    )
  }
  return timeline
}

export const clickOn = (tools: SceneTools, name: string): gsap.core.Timeline => {
  const cursor = tools.part("cursor")
  const ripple = tools.part("ripple")
  const target = tools.part(name)
  const center = centerOf(tools.stage, target)
  const point = { x: center.x + target.offsetWidth * 0.3, y: center.y + target.offsetHeight * 0.2 }
  return gsap
    .timeline()
    .set(cursor, { x: point.x + tools.em(9), y: point.y + tools.em(9), scale: 1 })
    .to(cursor, { autoAlpha: 1, duration: 0.2 })
    .to(cursor, { x: point.x, y: point.y, duration: 0.75, ease: "power3.inOut" }, "<")
    .set(ripple, { x: point.x, y: point.y, scale: 0.2 })
    .to(cursor, { scale: 0.8, duration: 0.12, ease: "power2.in", onStart: () => tools.sound("click") }, "+=0.15")
    .to(target, { scale: 0.94, duration: 0.12, ease: "power2.in" }, "<")
    .to(ripple, { autoAlpha: 0.55, duration: 0.05 })
    .to(ripple, { autoAlpha: 0, scale: 1, duration: 0.5, ease: "power2.out" })
    .to([cursor, target], { scale: 1, duration: 0.3, ease: "back.out(2.5)" }, "<")
    .to(cursor, { autoAlpha: 0, duration: 0.2 }, "<0.25")
}

/** Varias firmas a la vez salen juntas y con un solo sonido. */
export const signOn = (tools: SceneTools, names: string | string[], duration = 0.9): gsap.core.Timeline => {
  const timeline = gsap.timeline({ onStart: () => tools.sound("sign") })
  for (const name of [names].flat()) timeline.fromTo(tools.part(name).querySelectorAll("[data-qr]"), { autoAlpha: 0 }, { autoAlpha: 1, duration: duration * 0.3, stagger: duration * 0.12 }, 0)
  return timeline
}

export const swapStatus = (tools: SceneTools, name: string): gsap.core.Timeline => {
  const [before, after] = tools.parts(name)
  return gsap
    .timeline()
    .to(before!, { yPercent: -70, autoAlpha: 0, duration: 0.25, ease: "power2.in" })
    .fromTo(after!, { yPercent: 70, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.4, ease: "back.out(2)", onStart: () => tools.sound("status") })
}

const STATION_SCALE = 0.08

const offsetTo = (tools: SceneTools, fromName: string, toName: string): Point => {
  const from = centerOf(tools.stage, tools.part(fromName))
  const to = centerOf(tools.stage, tools.part(toName))
  return { x: to.x - from.x, y: to.y - from.y }
}

export const openFromStation = (tools: SceneTools, windowName: string, stationName: string): gsap.core.Tween =>
  gsap.fromTo(tools.part(windowName), { ...offsetTo(tools, windowName, stationName), scale: STATION_SCALE, autoAlpha: 0 }, { x: 0, y: 0, scale: 1, autoAlpha: 1, duration: 0.7, ease: "expo.out" })

export const foldIntoPaper = (tools: SceneTools, windowName: string): gsap.core.Timeline =>
  gsap
    .timeline()
    .to(tools.part(windowName), { scale: 0.2, autoAlpha: 0, duration: 0.4, ease: "power3.in" })
    .set(tools.part("paper"), { x: 0, y: 0, rotation: 0, scale: 0.6 }, "<")
    .to(tools.part("paper"), { scale: 1, autoAlpha: 1, duration: 0.4, ease: "back.out(2)" }, "-=0.12")

export const sendPaper = (tools: SceneTools, stationName: string): gsap.core.Timeline => {
  const paper = tools.part("paper")
  const { x, y } = offsetTo(tools, "paper", stationName)
  return gsap
    .timeline()
    .to(paper, { x, duration: 0.65, ease: "power1.in", onStart: () => tools.sound("paper") })
    .to(paper, { y, rotation: 14, scale: 0.3, duration: 0.65, ease: "power2.inOut" }, "<")
    .to(paper, { autoAlpha: 0, duration: 0.12 }, "-=0.08")
}
