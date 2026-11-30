import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { InstitutionalFooter } from "@/components/InstitutionalFooter"
import { renderWithProviders } from "@/test/render"

describe("InstitutionalFooter", () => {
  it("muestra el lema, el año en curso y la dirección responsable, y se oculta con la barra colapsada", () => {
    vi.useFakeTimers({ now: new Date("2031-03-05T12:00:00Z") })
    renderWithProviders(<InstitutionalFooter />)
    const motto = screen.getByText("La Universidad que Queremos")
    expect(screen.getByText("Copyright © 2031")).toBeInTheDocument()
    expect(screen.getByText("Dirección de TIC's | UEB")).toBeInTheDocument()
    expect(motto.parentElement).toHaveClass("group-data-[collapsible=icon]:hidden")
    vi.useRealTimers()
  })
})
