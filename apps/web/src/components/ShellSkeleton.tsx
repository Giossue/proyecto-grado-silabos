"use client"

import { ArrowLeftRight, Bell, ListChecks, Map as MapIcon, PersonStanding } from "lucide-react"
import { usePathname } from "next/navigation"
import { AppContent } from "@/components/AppContent"
import { AppShell } from "@/components/AppShell"
import { SidebarFrame } from "@/components/AppSidebar"
import { AppHeaderFrame, CONTENT_LINE, showsTutorial } from "@/components/AppSidebarHeader"
import { HeaderActionShape, HeaderUserShape } from "@/components/HeaderShapes"
import { NavMain } from "@/components/NavMain"
import { NoticeStripSkeleton } from "@/components/domain/DeadlineBanner"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { navItemsOf } from "@/composables/useMainNavItems"
import { matchRoute } from "@/lib/routeTable"
import { cn } from "@/lib/utils"

const MENU_WIDTHS = ["w-36", "w-44", "w-24", "w-32", "w-20"]

function MenuShape() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0" aria-hidden="true">
      {MENU_WIDTHS.map((width) => (
        <div key={width} className="flex h-5 items-center gap-2">
          <Skeleton className="size-4 shrink-0 bg-sidebar-foreground/20" />
          <Skeleton className={cn("h-3.5 bg-sidebar-foreground/20 group-data-[collapsible=icon]:hidden", width)} />
        </div>
      ))}
    </div>
  )
}

export function ShellSkeleton() {
  const pathname = usePathname()
  const { meta } = matchRoute(pathname).record
  if (!meta.requiresAuth || meta.shell === false || meta.layout === "workspace") return null
  const menu = navItemsOf(meta.roles?.[0])

  return (
    <AppShell variant="sidebar" className="h-dvh min-h-0 flex-col max-sm:h-auto max-sm:min-h-dvh">
      <AppHeaderFrame>
        <HeaderActionShape icon={ArrowLeftRight} label="Cambiar" extra="scope" />
        {showsTutorial(pathname) ? <HeaderActionShape icon={MapIcon} label="Tutorial" /> : null}
        <HeaderActionShape icon={PersonStanding} label="Accesibilidad" className="sm:hidden" />
        <HeaderActionShape icon={ListChecks} label="Pendientes" extra="checklist" />
        <HeaderActionShape icon={Bell} label="Notificaciones" />
        <HeaderUserShape />
      </AppHeaderFrame>
      <div className="flex min-h-0 w-full flex-1">
        <SidebarFrame>{menu.length > 0 ? <NavMain items={menu} /> : <MenuShape />}</SidebarFrame>
        <AppContent variant="sidebar" className={`${CONTENT_LINE} min-h-0 overflow-clip`}>
          <NoticeStripSkeleton />
          <p role="status" className="sr-only">Cargando la pantalla…</p>
        </AppContent>
      </div>
      <span aria-hidden="true" data-header-shape="accessibility" className={cn(buttonVariants(), "scroll-lock-offset fixed right-4 bottom-4 z-50 size-12 rounded-full shadow-menu max-sm:hidden")}>
        <PersonStanding className="size-7" />
      </span>
    </AppShell>
  )
}
