"use client"

import { AccessibilityToolbar } from "@/components/AccessibilityToolbar"
import { useWideScreen } from "@/hooks/use-wide-screen"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { Menu } from "lucide-react"
import { usePathname } from "next/navigation"
import { NavUser } from "@/components/NavUser"
import { NotificationsPopover } from "@/components/NotificationsPopover"
import { RoleDeadlineChip } from "@/components/domain/RoleDeadlineBanner"
import { ScopeSwitchButton } from "@/components/ScopeSwitchButton"
import { ScreenHelpButton } from "@/components/domain/ScreenHelpButton"
import { SetupChecklist } from "@/components/domain/SetupChecklist"
import { Button } from "@/components/ui/button"
import { SidebarTrigger, useSidebar } from "@ueb-development/ui-core/components/sidebar"
import { Tooltip } from "@ueb-development/ui-core/components/tooltip"
import { matchRoute } from "@/lib/routeTable"
import type { BreadcrumbItem } from "@/types"

function SidebarToggle() {
  const { state } = useSidebar()
  const label = state === "collapsed" ? "Mostrar menú" : "Ocultar menú"

  return (
    <Tooltip>
      <Tooltip.Trigger render={<SidebarTrigger className="-ml-1 max-sm:hidden" aria-label={label} />} />
      <Tooltip.Content side="bottom">{label}</Tooltip.Content>
    </Tooltip>
  )
}

type AppSidebarHeaderProps = {
  breadcrumbs?: BreadcrumbItem[]
  pageTitle?: string
  sidebar?: boolean
}

export function AppSidebarHeader({ sidebar = true }: AppSidebarHeaderProps) {
  const { toggleSidebar } = useSidebar()
  const wide = useWideScreen()
  const teacherSyllabus = matchRoute(usePathname()).record.path === "/docente/mis-silabos/:syllabus"

  return (
    <header data-app-header className="sticky top-0 z-30 flex h-(--app-header-height) lg:grid lg:grid-cols-[minmax(max-content,1fr)_minmax(0,max-content)_minmax(max-content,1fr)] shrink-0 items-center gap-2 border-b-2 border-navbar-border bg-sidebar px-4 text-sidebar-foreground pt-[env(safe-area-inset-top)] transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--app-header-compact-height) max-sm:fixed max-sm:scroll-lock-offset max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:h-(--mobile-nav-height) max-sm:justify-around max-sm:border-t max-sm:border-b-0 max-sm:pt-0 max-sm:pb-[env(safe-area-inset-bottom)] max-sm:shadow-menu">
      <div className="flex min-w-0 flex-1 items-center gap-2 max-sm:contents">
        {!sidebar ? (
          <div className="flex items-center max-sm:hidden" data-app-logo>
            <InstitutionalLogo />
          </div>
        ) : null}
        {sidebar ? <SidebarToggle /> : null}
        {sidebar ? (
          <Button type="button" variant="ghost" className="h-12 min-w-16 flex-col gap-0.5 px-3 order-3 sm:hidden" aria-label="Abrir el menú" onClick={toggleSidebar}>
            <Menu className="size-5" aria-hidden="true" />
            <span className="text-xs font-medium" aria-hidden="true">Menú</span>
          </Button>
        ) : null}
      </div>
      <p className="overflow-x-clip px-[0.3em] py-[0.25em] font-(family-name:--ueb-font-brand) text-[1.875rem] leading-normal font-normal text-ellipsis whitespace-nowrap max-lg:hidden">Sílabos UEB</p>
      <div className="ml-auto flex shrink-0 items-center gap-1 max-sm:contents sm:gap-2">
        <div className="max-sm:hidden"><RoleDeadlineChip /></div>
        <div className="max-sm:hidden"><ScopeSwitchButton /></div>
        {!teacherSyllabus ? <ScreenHelpButton navBar /> : null}
        {!wide ? <AccessibilityToolbar /> : null}
        <SetupChecklist />
        <NotificationsPopover />
        <NavUser />
      </div>
    </header>
  )
}
