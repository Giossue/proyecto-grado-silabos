"use client"

import { Play } from "lucide-react"
import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"
import { durationText, tutorialsFor, type TutorialSummary } from "@/components/domain/tutorials/catalog"
import { createSoundboard, readMuted, type Soundboard } from "@/components/domain/tutorials/sound"
import { TUTORIAL_DIALOG } from "@/components/domain/tutorials/tutorialGrid"
import { TutorialSkeleton } from "@/components/domain/tutorials/TutorialSkeleton"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { captureFocusOrigin, restoreFocus } from "@/lib/focusReturn"
import { cardTitleClass, highlightCardClass } from "@/lib/rowActivation"
import { cn } from "@/lib/utils"
import { useSession } from "@/state/session"

const loadShow = () => import("@/components/domain/tutorials/TutorialShow")
const TutorialShow = dynamic(loadShow, { ssr: false, loading: () => <TutorialSkeleton /> })

type Opened = { tutorial: TutorialSummary; sounds: Soundboard }

function Cover({ question, seconds }: Pick<TutorialSummary, "question" | "seconds">) {
  return (
    <span className="relative isolate flex aspect-video w-32 shrink-0 items-center justify-center overflow-hidden rounded-md bg-sidebar text-sidebar-foreground @md:w-full @md:flex-col @md:items-start @md:justify-between @md:p-3 @2xl:p-4 @4xl:p-6">
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-[url('/grid-shape.svg')] bg-cover bg-left opacity-50" />
      <span className="hidden flex-col gap-3 @md:flex @4xl:gap-4">
        <span aria-hidden="true" className="hidden h-1 w-10 rounded-full bg-navbar-border @2xl:block" />
        <span className="font-heading text-sm leading-tight font-semibold text-balance @xl:text-base @3xl:text-xl @4xl:text-2xl @5xl:text-3xl">{question}</span>
      </span>
      <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-sidebar-foreground text-sidebar transition-transform duration-250 group-hover/card:scale-110 motion-reduce:transition-none @md:size-8 @2xl:size-9 @4xl:size-12">
        <Play className="ml-0.5 size-4 fill-current @4xl:size-5" />
      </span>
      <span aria-hidden="true" className="absolute right-1.5 bottom-1.5 rounded-sm bg-sidebar/80 px-1.5 text-xs font-medium tabular-nums @4xl:right-4 @4xl:bottom-4">{durationText(seconds)}</span>
    </span>
  )
}

export function HomeTutorials() {
  const tutorials = tutorialsFor(useSession().session?.active_role?.code)
  const [opened, setOpened] = useState<Opened | null>(null)
  const shown = useShownWhileClosing(opened)
  const card = useRef<HTMLElement>(null)

  useEffect(() => () => opened?.sounds.close(), [opened])

  const open = (tutorial: TutorialSummary): void => {
    card.current = captureFocusOrigin()
    const sounds = createSoundboard(readMuted())
    sounds.resume()
    setOpened({ tutorial, sounds })
  }

  return (
    <section aria-labelledby="home-tutorials" data-tour="home-tutorials" className="@container flex min-w-0 flex-col gap-3">
      <h2 id="home-tutorials" className="text-lg font-semibold">
        Tutoriales
      </h2>
      <ul className="grid gap-4 @md:grid-cols-2">
        {tutorials.map((tutorial) => (
          <li key={tutorial.id}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => open(tutorial)}
              onPointerEnter={() => void loadShow()}
              onFocus={() => void loadShow()}
              className={cn("group/card focus-ring flex size-full cursor-pointer items-center gap-4 rounded-xl bg-card p-3 text-left text-card-foreground shadow-surface ring-1 ring-surface-ring outline-hidden @md:flex-col @md:items-stretch", highlightCardClass)}
            >
              <Cover question={tutorial.question} seconds={tutorial.seconds} />
              <span className="flex min-w-0 flex-col gap-0.5 @md:px-1 @md:pb-1">
                <span className={cn("font-heading leading-snug font-medium", cardTitleClass)}>{tutorial.title}</span>
                <span className="text-sm text-pretty text-muted-foreground">{tutorial.description}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={opened !== null} onOpenChange={(next) => (next ? undefined : setOpened(null))}>
        <DialogContent
          className={TUTORIAL_DIALOG}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            restoreFocus(card.current)
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
          }}
        >
          <DialogHeader>
            <DialogTitle>{shown?.tutorial.title}</DialogTitle>
            <DialogDescription>{shown?.tutorial.description}</DialogDescription>
          </DialogHeader>
          {shown ? <TutorialShow id={shown.tutorial.id} sounds={shown.sounds} /> : null}
        </DialogContent>
      </Dialog>
    </section>
  )
}
