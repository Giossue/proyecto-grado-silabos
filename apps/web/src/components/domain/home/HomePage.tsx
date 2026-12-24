"use client"

import { HomeTutorials } from "@/components/domain/home/HomeTutorials"
import { HomeWelcome } from "@/components/domain/home/HomeWelcome"
import { PageFrame } from "@/components/domain/PageFrame"

export default function HomePage() {
  return (
    <PageFrame title="Inicio" size="wide">
      <HomeWelcome />
      <HomeTutorials />
    </PageFrame>
  )
}
