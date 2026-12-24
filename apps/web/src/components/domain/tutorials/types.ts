import type { ComponentType } from "react"
import type { SceneTools } from "./motion"

export type TutorialChapter = { id: string; title: string; caption: string }

export type ChapterMotion = { main: gsap.core.Timeline; exit?: gsap.core.Timeline }

export type Tutorial = {
  id: string
  title: string
  description: string
  chapters: TutorialChapter[]
  Scene: ComponentType
  opening?: (tools: SceneTools) => gsap.core.Timeline
  motions: Record<string, (tools: SceneTools) => ChapterMotion>
}
