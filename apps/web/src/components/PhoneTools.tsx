"use client"

import { Map as MapIcon, PersonStanding } from "lucide-react"
import { usePathname } from "next/navigation"
import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@ueb-development/ui-core/components/sidebar"
import { showsTutorial } from "@/components/AppSidebarHeader"
import { requestAccessibilityPanel, requestScreenTour } from "@/lib/phoneMenu"
import { matchRoute } from "@/lib/routeTable"
import { useScreenHelp } from "@/state/screenHelp"

export function PhoneTools({ onChoose }: { onChoose: () => void }) {
  const pathname = usePathname()
  const { screen, path } = matchRoute(pathname).record
  const help = useScreenHelp(screen ?? path)
  const choose = (action: () => void) => () => {
    onChoose()
    action()
  }

  return (
    <SidebarGroup className="px-2 py-0 sm:hidden" data-phone-tools>
      <SidebarGroupLabel>Ayuda</SidebarGroupLabel>
      <SidebarMenu>
        {help && showsTutorial(pathname) ? (
          <SidebarMenuItem>
            <SidebarMenuButton onClick={choose(requestScreenTour)}>
              <MapIcon aria-hidden="true" />
              <span>Tutorial de pantalla</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}
        <SidebarMenuItem>
          <SidebarMenuButton onClick={choose(requestAccessibilityPanel)}>
            <PersonStanding aria-hidden="true" />
            <span>Accesibilidad</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarGroup>
  )
}
