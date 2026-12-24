"use client"

import { HomeWelcome } from "@/components/domain/home/HomeWelcome"
import { PageFrame } from "@/components/domain/PageFrame"

export default function HomePage() {
  return (
    <PageFrame title="Inicio" size="wide">
      <HomeWelcome />
    </PageFrame>
  )
}
