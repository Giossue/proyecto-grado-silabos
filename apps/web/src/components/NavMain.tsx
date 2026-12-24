"use client"

import { ChevronRight } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
  SidebarGroup, SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@ueb-development/ui-core/components/sidebar"
import { isUrlCurrent } from "@/composables/useCurrentUrl"
import { toUrl } from "@/lib/utils"
import type { NavigableHref, NavItem } from "@/types"

/** Icono de la opción; con algo pendiente lleva el punto rojo arriba a la derecha, como el de la campana. */
function NavIcon({ item }: { item: NavItem }) {
  const Icon = item.icon
  if (!Icon) return null
  if (!item.pending) return <Icon aria-hidden="true" />
  return (
    <span data-pending-icon="" className="relative inline-flex shrink-0 transition-surface in-data-active:text-sidebar-active-icon [:is(a,button):hover>&]:translate-x-0.5">
      <Icon className="size-4.5" aria-hidden="true" />
      <span aria-hidden="true" className="absolute -top-1 -right-1 size-2 rounded-full bg-destructive ring-1 ring-sidebar" />
      <span className="sr-only">Tiene pendientes. </span>
    </span>
  )
}

export function NavMain({ items }: { items: NavItem[] }) {
  const pathname = usePathname()
  const router = useRouter()
  const { state, isMobile } = useSidebar()
  const showsFlyout = state === "collapsed" && !isMobile
  const isCurrentUrl = (href: NavigableHref): boolean => isUrlCurrent(href, pathname)
  const isCurrentOrParentUrl = (href: NavigableHref): boolean => isUrlCurrent(href, pathname, true)
  const isItemActive = (item: NavItem): boolean =>
    item.isActive === true ||
    [item.href, ...(item.activeUrls ?? [])].some((url) => isCurrentOrParentUrl(url)) ||
    (item.items?.some((child) => isCurrentOrParentUrl(child.href)) ?? false)

  return (
    <SidebarGroup className="px-2 py-0">
      <SidebarGroupLabel>Menú</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => (
          <SidebarMenuItem key={item.title}>
            {!item.items?.length ? (
              <>
                <SidebarMenuButton
                  render={<Link href={toUrl(item.href)} aria-current={isCurrentUrl(item.href) ? "page" : undefined} />}
                  isActive={isItemActive(item)}
                  tooltip={item.title}
                >
                  <NavIcon item={item} />
                  <span>{item.title}</span>
                </SidebarMenuButton>
                {item.badge ? <SidebarMenuBadge>{item.badge > 99 ? "99+" : item.badge}</SidebarMenuBadge> : null}
              </>
            ) : showsFlyout ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton isActive={isItemActive(item)} tooltip={item.title}>
                    <NavIcon item={item} />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="right" align="start" className="w-56">
                  <DropdownMenuGroup>
                    {item.items.map((child) => (
                      <DropdownMenuItem key={child.title} onSelect={() => router.push(toUrl(child.href))}>
                        <NavIcon item={child} />
                        {child.title}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Collapsible className="group/collapsible" defaultOpen={isItemActive(item)}>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton isActive={isItemActive(item)}>
                    <NavIcon item={item} />
                    <span>{item.title}</span>
                    <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" aria-hidden="true" />
                  </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarMenuSub>
                    {item.items.map((child) => (
                      <SidebarMenuSubItem key={child.title}>
                        <SidebarMenuSubButton
                          render={<Link href={toUrl(child.href)} aria-current={isCurrentUrl(child.href) ? "page" : undefined} />}
                          isActive={isCurrentOrParentUrl(child.href)}
                        >
                          <NavIcon item={child} />
                          <span>{child.title}</span>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    ))}
                  </SidebarMenuSub>
                </CollapsibleContent>
              </Collapsible>
            )}
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
