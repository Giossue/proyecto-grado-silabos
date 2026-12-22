"use client"

import { InstitutionalFooter } from "@/components/InstitutionalFooter"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"

import { useEffect, useRef, type ReactNode } from "react"
import { NavFooter } from "@/components/NavFooter"
import { NavMain } from "@/components/NavMain"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@ueb-development/ui-core/components/sidebar"
import { useCurrentFullPath } from "@/composables/useCurrentUrl"
import { useMainNavItems } from "@/composables/useMainNavItems"
import type { NavItem } from "@/types"

const footerNavItems: NavItem[] = []

export function SidebarFrame({ children }: { children: ReactNode }) {
  return (
    <Sidebar collapsible="icon" variant="sidebar" className="border-sidebar">
      <SidebarHeader className="relative z-10">
        <div className="flex min-h-16 items-center p-2 transition-[padding] duration-200 ease-linear group-data-[collapsible=icon]:h-12 group-data-[collapsible=icon]:min-h-12 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0">
          <InstitutionalLogo />
        </div>
      </SidebarHeader>
      <SidebarContent className="relative z-10">
        {children}
      </SidebarContent>
      <SidebarFooter className="relative z-10">
        <NavFooter items={footerNavItems} />
        <InstitutionalFooter />
      </SidebarFooter>
    </Sidebar>
  )
}

export function AppSidebar() {
  const fullPath = useCurrentFullPath()
  const mainNavItems = useMainNavItems()
  const { isMobile, setOpenMobile } = useSidebar()
  const previousPath = useRef(fullPath)

  useEffect(() => {
    if (previousPath.current === fullPath) return
    previousPath.current = fullPath
    if (isMobile) setOpenMobile(false)
  }, [fullPath, isMobile, setOpenMobile])

  return (
    <SidebarFrame>
      <NavMain items={mainNavItems} />
    </SidebarFrame>
  )
}
