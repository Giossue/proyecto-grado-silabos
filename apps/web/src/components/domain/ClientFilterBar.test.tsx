import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"

const filter = { search: "", setSearch: vi.fn(), active: false, clear: vi.fn() }
const sort = { options: [{ value: "default", label: "Orden predeterminado" }], selected: "default", choose: vi.fn() }

describe("ClientFilterBar", () => {
  it("sin filtros ni orden no muestra el panel de filtros", () => {
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={filter} />)

    expect(document.body.querySelector('[data-slot="filter-sheet"]')).toBeNull()
  })

  it("con orden y sin filtros muestra «Ordenar por» dentro del panel de filtros", () => {
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={filter} sort={sort} />)
    const select = screen.getByRole("combobox", { name: "Ordenar por" })

    expect(select.id).toBe("probe-search-sort")
    expect(select.closest('[data-slot="filter-sheet"]')).not.toBeNull()
  })

  it("con solo orden, en pantallas anchas el panel no deja hueco junto al buscador", () => {
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={filter} sort={sort} />)

    const sheet = document.body.querySelector('[data-slot="filter-sheet"]')
    expect(sheet).toHaveClass("sm:hidden", "lg:hidden")
    expect(sheet).not.toHaveClass("lg:flex")
  })

  it.each([
    ["con filtros", { filters: <span>Filtro</span> }, filter],
    ["con la búsqueda activa", {}, { ...filter, search: "x", active: true }],
  ])("%s el panel sigue a la vista en pantallas anchas", (_, extra, current) => {
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={current} sort={sort} {...extra} />)

    const sheet = document.body.querySelector('[data-slot="filter-sheet"]')
    expect(sheet).not.toHaveClass("sm:hidden")
    expect(sheet).toHaveClass("lg:flex")
  })

  it("el buscador y los filtros llevan el mismo borde y sombra que la tabla", () => {
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={filter} sort={sort} />)

    expect(document.body.querySelector('[data-tour="filters"]')).toHaveClass(
      "[&_input]:border-surface-ring",
      "[&_input]:shadow-surface",
      "[&_[data-slot=select-trigger]]:border-surface-ring",
      "[&_[data-slot=select-trigger]]:shadow-surface",
      "[--input-hover:var(--surface-ring)]",
    )
  })

  it("respeta el id del selector de orden cuando se indica", () => {
    render(<ClientFilterBar inputId="probe-search" sortInputId="probe-sort" label="Buscar" placeholder="Buscar" filter={filter} sort={sort} filters={<span>Filtro</span>} />)

    expect(screen.getByRole("combobox", { name: "Ordenar por" }).id).toBe("probe-sort")
  })
})
