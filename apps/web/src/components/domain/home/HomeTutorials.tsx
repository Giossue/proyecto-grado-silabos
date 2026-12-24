"use client"

import dynamic from "next/dynamic"
import { TutorialSkeleton } from "@/components/domain/tutorials/TutorialSkeleton"

const SyllabusJourneyTutorial = dynamic(() => import("@/components/domain/tutorials/SyllabusJourneyTutorial"), { ssr: false, loading: () => <TutorialSkeleton /> })

export function HomeTutorials() {
  return (
    <section aria-labelledby="home-tutorials" className="flex flex-col gap-3">
      <h2 id="home-tutorials" className="text-lg font-semibold">
        Tutoriales
      </h2>
      <SyllabusJourneyTutorial />
    </section>
  )
}
