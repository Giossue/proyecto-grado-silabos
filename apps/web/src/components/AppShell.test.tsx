import { act, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { Sidebar, SidebarTrigger } from "@ueb-development/ui-core/components/sidebar"
import { AppShell } from "@/components/AppShell"
import { renderWithProviders } from "@/test/render"

const root = document.documentElement
const frames = () => act(() => new Promise<void>((resolve) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))) }))
const sidebar = () => document.querySelector('[data-slot="sidebar"]')!

describe("menú recordado al recargar", () => {
  afterEach(() => {
    document.cookie = "sidebar_state=; path=/; max-age=0"
    root.removeAttribute("data-sidebar-start")
  })

  it("si se dejó contraído sigue contraído, suelta la marca del arranque y al pulsar se abre", async () => {
    document.cookie = "sidebar_state=false; path=/"
    root.setAttribute("data-sidebar-start", "collapsed")
    renderWithProviders(<AppShell><Sidebar collapsible="icon">Menú</Sidebar><SidebarTrigger /></AppShell>)

    expect(sidebar()).toHaveAttribute("data-state", "collapsed")
    await frames()
    expect(root).not.toHaveAttribute("data-sidebar-start")
    act(() => screen.getByRole("button").click())
    expect(sidebar()).toHaveAttribute("data-state", "expanded")
  })
})
