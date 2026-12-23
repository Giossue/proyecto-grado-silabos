"use client"

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { SidebarProvider } from "@ueb-development/ui-core/components/sidebar"
import { cn } from "@/lib/utils"
import type { AppVariant } from "@/types"

const subscribeNothing = (): (() => void) => () => undefined
const storedOpen = (): boolean => !document.cookie.includes("sidebar_state=false")

const releaseStart = (): void => {
  if (storedOpen() || document.querySelector('[data-slot="sidebar"][data-collapsible="icon"]')) document.documentElement.removeAttribute("data-sidebar-start")
}

function RememberedSidebar({ className, children }: { className?: string; children: ReactNode }) {
  const stored = useSyncExternalStore(subscribeNothing, storedOpen, () => true)
  const [chosen, setChosen] = useState<boolean | null>(null)

  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(releaseStart)
    })
    return () => cancelAnimationFrame(frame)
  }, [stored])

  const change = (open: boolean): void => {
    releaseStart()
    setChosen(open)
  }

  return (
    <SidebarProvider className={className} open={chosen ?? stored} onOpenChange={change}>
      {children}
    </SidebarProvider>
  )
}

export function AppShell({ variant = "sidebar", className, children }: { variant?: AppVariant; className?: string; children: ReactNode }) {
  if (variant === "header") {
    return <div className={cn("flex min-h-screen w-full flex-col", className)}>{children}</div>
  }

  return <RememberedSidebar className={className}>{children}</RememberedSidebar>
}
