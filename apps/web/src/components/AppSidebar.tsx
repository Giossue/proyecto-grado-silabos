"use client"

import Image from "next/image"
import { InstitutionalFooter } from "@/components/InstitutionalFooter"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"

import { useEffect, useRef} from "react"
import { NavFooter } from "@/components/NavFooter"
import { NavMain } from "@/components/NavMain"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar"
import { useCurrentFullPath } from "@/composables/useCurrentUrl"
import { useMainNavItems } from "@/composables/useMainNavItems"
import type { NavItem } from "@/types"

const footerNavItems: NavItem[] = []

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
    <>
      <Sidebar collapsible="icon" variant="sidebar" className="border-sidebar">
        <Image src="/sidebar-grid.svg" width={256} height={288} unoptimized alt="" aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-72 w-full object-cover object-right-bottom opacity-5 group-data-[collapsible=icon]:hidden" />
        <SidebarHeader className="relative z-10">
          <div className="flex min-h-16 items-center p-2 transition-[padding] duration-200 ease-linear group-data-[collapsible=icon]:h-12 group-data-[collapsible=icon]:min-h-12 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0">
            <InstitutionalLogo />
          </div>
        </SidebarHeader>
        <SidebarContent className="relative z-10">
          <NavMain items={mainNavItems} />
        </SidebarContent>
        <SidebarFooter className="relative z-10">
          <NavFooter items={footerNavItems} />
          <InstitutionalFooter />
        </SidebarFooter>
      </Sidebar>
    </>
  )
}
