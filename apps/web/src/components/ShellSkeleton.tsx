"use client"

import { usePathname } from "next/navigation"
import { SidebarContent, Sidebar, SidebarFooter, SidebarHeader } from "@ueb-development/ui-core/components/sidebar"
import { AppContent } from "@/components/AppContent"
import { AppShell } from "@/components/AppShell"
import { APP_HEADER_CLASSES } from "@/components/AppSidebarHeader"
import { NoticeStripSkeleton } from "@/components/domain/DeadlineBanner"
import { InstitutionalFooter } from "@/components/InstitutionalFooter"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { Skeleton } from "@/components/ui/skeleton"
import { matchRoute } from "@/lib/routeTable"

const MENU_WIDTHS = ["w-36", "w-44", "w-24", "w-32", "w-20"]

const HEADER_ACTIONS = 4

export function ShellSkeleton() {
  const { meta } = matchRoute(usePathname()).record
  if (!meta.requiresAuth || meta.shell === false || meta.layout === "workspace") return null

  return (
    <AppShell variant="sidebar" className="h-dvh min-h-0 max-sm:h-auto max-sm:min-h-dvh">
      <Sidebar collapsible="icon" variant="sidebar" className="border-sidebar">
        <SidebarHeader className="relative z-10">
          <div className="flex min-h-16 items-center p-2 group-data-[collapsible=icon]:h-12 group-data-[collapsible=icon]:min-h-12 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0">
            <InstitutionalLogo />
          </div>
        </SidebarHeader>
        <SidebarContent className="relative z-10">
          <div className="flex flex-col gap-4 px-4 pt-2 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0" aria-hidden="true">
            {MENU_WIDTHS.map((width) => (
              <div key={width} className="flex h-5 items-center gap-2">
                <Skeleton className="size-4 shrink-0 bg-sidebar-foreground/20" />
                <Skeleton className={`h-3.5 bg-sidebar-foreground/20 group-data-[collapsible=icon]:hidden ${width}`} />
              </div>
            ))}
          </div>
        </SidebarContent>
        <SidebarFooter className="relative z-10">
          <InstitutionalFooter />
        </SidebarFooter>
      </Sidebar>
      <AppContent variant="sidebar" className="min-h-0 overflow-clip">
        <header data-app-header className={APP_HEADER_CLASSES}>
          <div className="flex min-w-0 flex-1 items-center gap-2 max-sm:hidden">
            <Skeleton className="size-6 bg-sidebar-foreground/20" />
          </div>
          <p className="overflow-x-clip px-[0.3em] py-[0.25em] font-(family-name:--ueb-font-brand) text-[1.875rem] leading-normal font-normal text-ellipsis whitespace-nowrap max-lg:hidden">Sílabos UEB</p>
          <div className="ml-auto flex shrink-0 items-center gap-3 max-sm:contents" aria-hidden="true">
            {Array.from({ length: HEADER_ACTIONS }, (_, index) => (
              <Skeleton key={index} className="size-8 rounded-full bg-sidebar-foreground/20" />
            ))}
          </div>
        </header>
        <NoticeStripSkeleton />
        <p role="status" className="sr-only">Cargando la pantalla…</p>
      </AppContent>
    </AppShell>
  )
}
