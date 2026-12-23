"use client"

import { AccessibilityToolbar } from "@/components/AccessibilityToolbar"
import { useWideScreen } from "@/hooks/use-wide-screen"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { Menu } from "lucide-react"
import { usePathname } from "next/navigation"
import type { ReactNode, Ref } from "react"
import { NavUser } from "@/components/NavUser"
import { NotificationsPopover } from "@/components/NotificationsPopover"
import { ScopeSwitchButton } from "@/components/ScopeSwitchButton"
import { ScreenHelpButton } from "@/components/domain/ScreenHelpButton"
import { SetupChecklist } from "@/components/domain/SetupChecklist"
import { Button } from "@/components/ui/button"
import { SidebarTrigger, useSidebar } from "@ueb-development/ui-core/components/sidebar"
import { Tooltip } from "@ueb-development/ui-core/components/tooltip"
import { rememberHeader } from "@/lib/headerMemory"
import { matchRoute } from "@/lib/routeTable"
import { cn } from "@/lib/utils"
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

const APP_HEADER_CLASSES = "[&_button:is(:hover,[aria-expanded=true])]:bg-navbar-hover [&_button:is(:hover,[aria-expanded=true])]:text-sidebar-foreground sticky top-0 z-30 flex h-(--app-header-height) lg:grid lg:grid-cols-[minmax(max-content,1fr)_minmax(0,max-content)_minmax(max-content,1fr)] shrink-0 items-center gap-2 border-navbar-border bg-sidebar px-4 text-sidebar-foreground pt-[env(safe-area-inset-top)] transition-[width] ease-linear max-sm:fixed max-sm:scroll-lock-offset max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:h-(--mobile-nav-height) max-sm:justify-around max-sm:border-t max-sm:pt-0 max-sm:pb-[env(safe-area-inset-bottom)] max-sm:shadow-menu"

export const CONTENT_LINE = "sm:border-t-2 sm:border-navbar-border"

export const showsTutorial = (pathname: string): boolean => matchRoute(pathname).record.path !== "/docente/mis-silabos/:syllabus"

type AppHeaderFrameProps = {
  sidebar?: boolean
  actions?: Ref<HTMLDivElement>
  children: ReactNode
}

export function AppHeaderFrame({ sidebar = true, actions, children }: AppHeaderFrameProps) {
  const { toggleSidebar } = useSidebar()

  return (
    <header data-app-header className={APP_HEADER_CLASSES}>
      <div className="flex min-w-0 flex-1 items-center gap-2 max-sm:contents">
        <div className={cn("flex shrink-0 items-center max-sm:hidden", sidebar && "md:w-[calc(var(--sidebar-width)-1rem)]")} data-app-logo>
          <InstitutionalLogo />
        </div>
        {sidebar ? <SidebarToggle /> : null}
        {sidebar ? (
          <Button type="button" variant="ghost" className="h-12 min-w-16 flex-col gap-0.5 px-3 order-3 sm:hidden" aria-label="Abrir el menú" onClick={toggleSidebar}>
            <Menu className="size-5" aria-hidden="true" />
            <span className="text-xs font-medium" aria-hidden="true">Menú</span>
          </Button>
        ) : null}
      </div>
      <p className="overflow-x-clip px-[0.3em] py-[0.25em] font-(family-name:--ueb-font-brand) text-[1.875rem] leading-normal font-normal text-ellipsis whitespace-nowrap max-lg:hidden">Sílabos UEB</p>
      <div ref={actions} className="ml-auto flex shrink-0 items-center gap-1 max-sm:contents sm:gap-2">
        {children}
      </div>
    </header>
  )
}

type AppSidebarHeaderProps = {
  breadcrumbs?: BreadcrumbItem[]
  pageTitle?: string
  sidebar?: boolean
}

export function AppSidebarHeader({ sidebar = true }: AppSidebarHeaderProps) {
  const wide = useWideScreen()
  const pathname = usePathname()

  return (
    <AppHeaderFrame sidebar={sidebar} actions={rememberHeader}>
      <div className="max-sm:hidden"><ScopeSwitchButton /></div>
      {showsTutorial(pathname) ? <ScreenHelpButton navBar /> : null}
      {!wide ? <AccessibilityToolbar /> : null}
      <SetupChecklist />
      <NotificationsPopover />
      <NavUser />
    </AppHeaderFrame>
  )
}
