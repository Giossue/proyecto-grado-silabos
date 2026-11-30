import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { InstitutionalFooter } from "@/components/InstitutionalFooter"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { renderWithProviders } from "@/test/render"

describe("marca institucional de la barra lateral", () => {
  it("deja solo el lema en el pie, sin año ni dirección, y lo oculta con la barra colapsada", () => {
    renderWithProviders(<InstitutionalFooter />)
    const motto = screen.getByText("La Universidad que Queremos")
    expect(motto.parentElement).toHaveClass("group-data-[collapsible=icon]:hidden")
    expect(document.body.textContent).not.toMatch(/Copyright|Dirección de TIC/)
  })

  it("muestra el escudo de la guía con el nombre de la universidad y deja solo el escudo al colapsar", () => {
    renderWithProviders(<InstitutionalLogo />)
    expect(screen.getByRole("img", { name: "Universidad Estatal de Bolívar" }).getAttribute("src")).toContain("logo-ueb-escudo.png")
    const text = screen.getByText("UEB").parentElement!
    expect(text.textContent).toBe("UEBUniversidad Estatal de Bolívar")
    expect(text).toHaveClass("group-data-[collapsible=icon]:hidden")
  })
})
