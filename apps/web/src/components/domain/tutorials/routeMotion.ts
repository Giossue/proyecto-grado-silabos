import { gsap } from "gsap"
import { appear, foldIntoPaper, sendPaper, type SceneTools } from "./motion"

export const showRoute = (tools: SceneTools): gsap.core.Tween => appear(tools.parts("station"), { stagger: 0.1 })

export const arriveAt = (tools: SceneTools, index: number): gsap.core.Tween => appear(tools.part(`station-active-${index}`), { onStart: () => tools.sound("pop") })

export const finishStation = (tools: SceneTools, index: number): gsap.core.Tween => appear(tools.part(`station-done-${index}`))

export const deliverTo = (tools: SceneTools, windowName: string, next: number, total: number): gsap.core.Timeline =>
  gsap
    .timeline()
    .add(foldIntoPaper(tools, windowName))
    .add(finishStation(tools, next - 1), "-=0.2")
    .add(sendPaper(tools, `station-${next}`), "-=0.1")
    .to(tools.part("route-line"), { scaleX: next / (total - 1), duration: 0.65, ease: "power2.inOut" }, "<")
