"use client"

import { useState, useSyncExternalStore, type ReactNode } from "react"
import { SidebarProvider } from "@ueb-development/ui-core/components/sidebar"
import { cn } from "@/lib/utils"
import type { AppVariant } from "@/types"

const subscribeNothing = (): (() => void) => () => undefined
const storedOpen = (): boolean => !document.cookie.includes("sidebar_state=false")

function RememberedSidebar({ className, children }: { className?: string; children: ReactNode }) {
  const stored = useSyncExternalStore(subscribeNothing, storedOpen, () => true)
  const [chosen, setChosen] = useState<boolean | null>(null)

  return (
    <SidebarProvider className={className} open={chosen ?? stored} onOpenChange={setChosen}>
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
