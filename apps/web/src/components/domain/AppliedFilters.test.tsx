import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"

const STATES = [{ value: "draft", label: "Borrador" }]

const chips = (): HTMLElement | null => screen.queryByRole("group", { name: "Filtros aplicados" })

describe("Filtros aplicados", () => {
  it("sin filtros elegidos no hay etiquetas", () => {
    expect(appliedFilter("all", STATES, vi.fn())).toEqual([])
    render(<ClientFilterBar inputId="probe" label="Buscar" placeholder="Buscar" filter={{ search: "", setSearch: vi.fn(), active: false, clear: vi.fn() }} />)

    expect(chips()).toBeNull()
  })

  it("la etiqueta dice de qué filtro es, y sin nombre de filtro deja solo la opción", () => {
    expect(appliedFilter("draft", STATES, vi.fn(), "Estado").map((filter) => filter.label)).toEqual(["Estado: Borrador"])
    expect(appliedFilter("draft", STATES, vi.fn()).map((filter) => filter.label)).toEqual(["Borrador"])
  })

  it("cada filtro se ve y se quita desde su etiqueta, y «Quitar filtros» sale una sola vez", () => {
    const remove = vi.fn()
    const clear = vi.fn()
    render(
      <ClientFilterBar
        inputId="probe"
        label="Buscar"
        placeholder="Buscar"
        filter={{ search: "", setSearch: vi.fn(), active: true, clear }}
        filters={<span>Filtro</span>}
        applied={appliedFilter("draft", STATES, remove)}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtro Borrador" }))
    expect(remove).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole("button", { name: "Quitar filtros" }))
    expect(clear).toHaveBeenCalledTimes(1)
  })
})
