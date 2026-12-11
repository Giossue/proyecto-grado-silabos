import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { InstitutionalFooter } from "@/components/InstitutionalFooter"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { renderWithProviders } from "@/test/render"

describe("marca institucional de la barra lateral", () => {
  it("deja solo el lema en el pie, sin año ni dirección, y lo oculta con la barra colapsada", () => {
    renderWithProviders(<InstitutionalFooter />)
    const motto = screen.getByText("La Universidad que Queremos")
    expect(motto).toHaveClass("font-(family-name:--ueb-font-brand)")
    expect(motto.parentElement).toHaveClass("group-data-[collapsible=icon]:hidden")
    expect(document.body.textContent).not.toMatch(/Copyright|Dirección de TIC/)
  })

  it("muestra el logo horizontal de la guía, en blanco, y deja solo el escudo al colapsar", () => {
    renderWithProviders(<InstitutionalLogo />)
    const [logo, shield] = screen.getAllByRole("img", { name: "Universidad Estatal de Bolívar" })
    expect(logo.getAttribute("src")).toContain("logo-ueb-blanco.png")
    expect(logo).toHaveClass("group-data-[collapsible=icon]:hidden")
    expect(shield.getAttribute("src")).toContain("logo-ueb-escudo.png")
    expect(shield.parentElement).toHaveClass("hidden", "group-data-[collapsible=icon]:flex")
  })
})
