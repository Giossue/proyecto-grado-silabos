"use client"

import { syllabusJourney } from "./syllabus-journey"
import TutorialPlayer from "./TutorialPlayer"

export default function SyllabusJourneyTutorial() {
  return <TutorialPlayer tutorial={syllabusJourney} />
}
