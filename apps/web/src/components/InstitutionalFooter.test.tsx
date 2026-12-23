import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { InstitutionalFooter } from "@/components/InstitutionalFooter"
import { InstitutionalLogo } from "@/components/InstitutionalLogo"
import { renderWithProviders } from "@/test/render"

describe("marca institucional de la barra lateral", () => {
  it("muestra el lema, el copyright del año y la Carrera de Software, y lo oculta con la barra colapsada", () => {
    renderWithProviders(<InstitutionalFooter />)
    const motto = screen.getByText("La Universidad que Queremos")
    expect(motto).toHaveClass("font-(family-name:--ueb-font-brand)")
    expect(motto.parentElement).toHaveClass("group-data-[collapsible=icon]:hidden")
    expect(screen.getByText(`Copyright © ${new Date().getFullYear()}`)).toBeTruthy()
    expect(screen.getByText("Carrera de Software")).toBeTruthy()
    expect(document.body.textContent).not.toContain("Dirección de TIC")
  })

  it("muestra siempre el logo horizontal de la guía, en blanco, también con el menú contraído", () => {
    renderWithProviders(<InstitutionalLogo />)
    const logo = screen.getByRole("img", { name: "Universidad Estatal de Bolívar" })
    expect(logo.getAttribute("src")).toContain("logo-ueb-blanco.png")
    expect(logo.className).not.toContain("collapsible")
  })
})
