import { SidebarProvider } from "@ueb-development/ui-core/components/sidebar"
import { describe, expect, it } from "vitest"
import { AppHeaderFrame } from "@/components/AppSidebarHeader"
import { renderWithProviders } from "@/test/render"

const header = (sidebar: boolean): HTMLElement => {
  const { container } = renderWithProviders(<SidebarProvider><AppHeaderFrame sidebar={sidebar}>Cuenta</AppHeaderFrame></SidebarProvider>)
  return container.querySelector<HTMLElement>("[data-app-header]")!
}

describe("línea roja de la barra superior", () => {
  it("sin menú lateral va en la barra, porque el contenido no la dibuja", () => {
    expect(header(false)).toHaveClass("sm:border-b-2", "border-navbar-border")
  })

  it("con menú lateral la barra no la lleva: va solo sobre el contenido", () => {
    expect(header(true)).not.toHaveClass("sm:border-b-2")
  })
})
