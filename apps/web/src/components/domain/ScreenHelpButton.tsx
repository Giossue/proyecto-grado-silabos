"use client"

import type { Driver, DriveStep } from "driver.js"
import { Map as MapIcon } from "lucide-react"
import { usePathname } from "next/navigation"
import { useEffect, useEffectEvent, useRef } from "react"
import { HEADER_ACTION_CLASSES } from "@/components/HeaderShapes"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useCurrentFullPath } from "@/composables/useCurrentUrl"
import { helpScreens } from "@/lib/helpScreens"
import { scrollBehavior } from "@/lib/motion"
import { focusMenuButton, screenTourRequests } from "@/lib/phoneMenu"
import { matchRoute } from "@/lib/routeTable"
import { screenTours } from "@/lib/screenTours"
import { cn } from "@/lib/utils"
import { useScreenHelp } from "@/state/screenHelp"

const loadDriver = async (): Promise<typeof import("driver.js").driver> => {
  const [module] = await Promise.all([import("driver.js"), import("driver.js/dist/driver.css")])

  return module.driver
}

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const visible = (selector: string): HTMLElement | null => {
  const element = document.querySelector<HTMLElement>(selector)

  return element && element.getClientRects().length > 0 ? element : null
}

/** Screen tutorial button for a header. With `inMenu`, on phones the tutorial starts from the side menu instead. */
export function ScreenHelpButton({ inMenu = false }: { inMenu?: boolean }) {
  const pathname = usePathname()
  const fullPath = useCurrentFullPath()
  const button = useRef<HTMLButtonElement | null>(null)
  const tour = useRef<Driver | null>(null)
  const matched = matchRoute(pathname).record
  const screen = matched.screen ?? matched.path
  const help = useScreenHelp(screen)
  const title = helpScreens.find((item) => item.key === screen)?.label ?? help?.title ?? ""
  const paragraphs = (help?.content ?? "").split(/\n{2,}/).map((text) => text.trim()).filter(Boolean)

  const stop = (): void => {
    tour.current?.destroy()
    tour.current = null
  }

  useEffect(() => {
    return () => {
      tour.current?.destroy()
      tour.current = null
    }
  }, [fullPath])

  const start = async (fromMenu = false): Promise<void> => {
    const driver = await loadDriver()
    stop()
    const found = (screenTours[screen] ?? [])
      .map((item) => ({ item, element: visible(item.selector) }))
      .filter((entry): entry is { item: (typeof entry)["item"]; element: HTMLElement } => entry.element !== null)
    const steps: DriveStep[] = found.length === 0
      ? [{ popover: { title, description: paragraphs.map(escape).join("<br><br>") } }]
      : found.map(({ item, element }) => ({ element, popover: { title: item.title, description: escape(item.description), side: item.side ?? "bottom", align: "center" as const } }))
    tour.current = driver({
      steps,
      popoverClass: "setup-popover screen-tour",
      showProgress: found.length > 0,
      progressText: "{{current}} de {{total}}",
      nextBtnText: "Siguiente",
      prevBtnText: "Anterior",
      doneBtnText: "Listo",
      showButtons: found.length > 0 ? ["next", "previous", "close"] : ["close"],
      disableActiveInteraction: true,
      smoothScroll: scrollBehavior() === "smooth",
      stagePadding: 6,
      stageRadius: 8,
      overlayOpacity: 0.55,
      onDestroyed: () => {
        tour.current = null
        if (fromMenu) focusMenuButton()
        else button.current?.focus({ focusVisible: false } as FocusOptions)
      },
    })
    tour.current.drive()
  }

  const startFromMenu = useEffectEvent(() => void start(true))
  useEffect(() => (inMenu ? screenTourRequests.subscribe(() => startFromMenu()) : undefined), [inMenu])

  if (!help) return null

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            ref={button}
            type="button"
            variant="ghost"
            size="icon-sm"
            className={cn(HEADER_ACTION_CLASSES, inMenu && "max-sm:hidden")}
            aria-label="Tutorial de pantalla"
            onClick={() => void start()}
          >
            <MapIcon aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Tutorial de pantalla</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
