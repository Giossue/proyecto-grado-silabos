import { gsap } from "gsap"
import type { SceneTools } from "./motion"
import type { Tutorial } from "./types"

export type ChapterSpan = { start: number; still: number; end: number }

export type BuiltTutorial = { timeline: gsap.core.Timeline; spans: ChapterSpan[] }

const hideTitle = (tools: SceneTools): gsap.core.Timeline =>
  gsap
    .timeline()
    .to(tools.part("title-play"), { scale: 1.6, autoAlpha: 0, duration: 0.35, ease: "power2.out" })
    .to(tools.part("title-text"), { y: tools.em(-2), autoAlpha: 0, duration: 0.35, ease: "power2.in" }, "<0.1")

export const buildTutorial = (tutorial: Tutorial, tools: SceneTools): BuiltTutorial => {
  const timeline = gsap.timeline({ paused: true }).add(hideTitle(tools))
  if (tutorial.opening) timeline.add(tutorial.opening(tools))
  const captions = tools.parts("caption")
  const spans = tutorial.chapters.map(({ id }, index) => {
    const motion = tutorial.motions[id]
    if (!motion) throw new Error(`El tutorial «${tutorial.id}» no tiene la etapa «${id}»`)
    const start = timeline.duration()
    const { main, exit } = motion(tools)
    timeline.add(main)
    const still = timeline.duration()
    if (exit) timeline.add(exit)
    timeline.fromTo(captions[index]!, { y: tools.em(0.8), autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, ease: "power3.out" }, start)
    if (exit) timeline.to(captions[index]!, { autoAlpha: 0, duration: 0.25 }, still + exit.duration() - 0.25)
    return { start, still, end: timeline.duration() }
  })
  return { timeline, spans }
}

export const chapterAt = (spans: ChapterSpan[], time: number): number => {
  const next = spans.findIndex((span) => time < span.start)
  return next === -1 ? spans.length - 1 : Math.max(next - 1, 0)
}

export const chapterProgress = ({ start, end }: ChapterSpan, time: number): number => Math.min(Math.max((time - start) / Math.max(end - start, 0.001), 0), 1)
