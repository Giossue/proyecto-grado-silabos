"use client"

import { adminProcess } from "./admin-process"
import type { TutorialId } from "./catalog"
import { coordinationCorrection } from "./coordination-correction"
import { libraryVerification } from "./library-verification"
import type { Soundboard } from "./sound"
import { syllabusJourney } from "./syllabus-journey"
import { teacherSyllabus } from "./teacher-syllabus"
import TutorialPlayer from "./TutorialPlayer"
import type { Tutorial } from "./types"

export const SCRIPTS: Record<TutorialId, Tutorial> = { syllabusJourney, teacherSyllabus, coordinationCorrection, libraryVerification, adminProcess }

export default function TutorialShow({ id, sounds }: { id: TutorialId; sounds: Soundboard }) {
  return <TutorialPlayer tutorial={SCRIPTS[id]} sounds={sounds} autoPlay />
}
