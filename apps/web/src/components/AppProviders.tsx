"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import { Suspense, type MouseEvent, type ReactNode } from "react"
import AppEvents from "@/components/AppEvents"
import { ErrorShake } from "@/components/domain/ErrorShake"
import RouteGuard from "@/components/RouteGuard"
import { ShellSkeleton } from "@/components/ShellSkeleton"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { CONTENT_ID, focusContent } from "@/lib/pageAnnouncement"
import { getQueryClient } from "@/lib/queryClient"

const skipToContent = (event: MouseEvent<HTMLAnchorElement>): void => {
  event.preventDefault()
  focusContent()
}

export function AppProviders({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient()

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppEvents />
        <ErrorShake />
        <a href={`#${CONTENT_ID}`} className="sr-only z-50 rounded-md bg-background px-4 py-2 text-sm font-medium text-foreground shadow-menu focus:not-sr-only focus:fixed focus:top-2 focus:left-2" onClick={skipToContent}>Saltar al contenido</a>
        <Suspense fallback={<ShellSkeleton />}>
          <RouteGuard>{children}</RouteGuard>
        </Suspense>
        <Toaster position="top-center" expand />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
