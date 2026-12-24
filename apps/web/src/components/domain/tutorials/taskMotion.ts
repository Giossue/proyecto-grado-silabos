import { gsap } from "gsap"
import { appear, type SceneTools } from "./motion"
import { arriveAt, finishStation } from "./routeMotion"

export const enterWindow = (tools: SceneTools, name: string): gsap.core.Tween =>
  gsap.fromTo(tools.part(name), { x: tools.em(7), autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.6, ease: "expo.out", onStart: () => tools.sound("paper") })

export const beginStep = (tools: SceneTools, index: number, windowName?: string): gsap.core.Timeline => {
  const timeline = gsap.timeline().add(arriveAt(tools, index))
  return windowName ? timeline.add(enterWindow(tools, windowName), "<0.1") : timeline
}

export const endStep = (tools: SceneTools, index: number, total: number, windowName?: string): gsap.core.Timeline => {
  const timeline = gsap.timeline().add(finishStation(tools, index))
  if (index < total - 1) timeline.to(tools.part("route-line"), { scaleX: (index + 1) / (total - 1), duration: 0.5, ease: "power2.inOut" }, "<")
  if (windowName) timeline.to(tools.part(windowName), { x: tools.em(-7), autoAlpha: 0, duration: 0.35, ease: "power2.in" }, "<")
  return timeline
}

export const openDialog = (tools: SceneTools, behind: string, dialog: string): gsap.core.Timeline =>
  gsap
    .timeline()
    .to(tools.part(behind), { opacity: 0.35, duration: 0.3 })
    .add(appear(tools.part(dialog), { onStart: () => tools.sound("pop") }), "<")

export const closeDialog = (tools: SceneTools, behind: string, dialog: string): gsap.core.Timeline =>
  gsap
    .timeline()
    .to(tools.part(dialog), { scale: 0.85, autoAlpha: 0, duration: 0.25, ease: "power2.in" })
    .to(tools.part(behind), { opacity: 1, duration: 0.3 }, "<0.1")

export const mark = (tools: SceneTools, name: string): gsap.core.Tween => appear(tools.part(name), { onStart: () => tools.sound("pop") })

export const markAll = (tools: SceneTools, name: string, each: number): gsap.core.Tween => appear(tools.parts(name), { stagger: { each, onStart: () => tools.sound("pop") } })

export const fadeText = (tools: SceneTools, name: string): gsap.core.Tween =>
  gsap.fromTo(tools.part(name), { autoAlpha: 0, x: tools.em(-0.6) }, { autoAlpha: 1, x: 0, duration: 0.3, onStart: () => tools.sound("key") })

export const hold = (seconds: number): gsap.core.Tween => gsap.to({}, { duration: seconds })
