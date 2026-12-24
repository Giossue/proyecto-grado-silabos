"use client"

import { HomePending } from "@/components/domain/home/HomePending"
import { HomeTutorials } from "@/components/domain/home/HomeTutorials"
import { HomeWelcome } from "@/components/domain/home/HomeWelcome"
import { PageFrame } from "@/components/domain/PageFrame"

export default function HomePage() {
  return (
    <PageFrame title="Inicio" titleHidden size="document">
      <HomeWelcome />
      <div className="@container">
        <div className="grid items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
          <HomeTutorials />
          <HomePending />
        </div>
      </div>
    </PageFrame>
  )
}
