import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { renderWithProviders } from "@/test/render"

describe("ancho del buscador", () => {
  it("las dos barras de listas limitan el buscador y no lo estiran", () => {
    const { container } = renderWithProviders(
      <>
        <form><FilterToolbar active={false} onClear={vi.fn()} search={<input type="search" />} /></form>
        <ClientFilterBar inputId="busca" label="Buscar" placeholder="Buscar" filter={{ search: "", setSearch: vi.fn(), active: false, clear: vi.fn() }} />
      </>,
    )
    const bars = [...container.querySelectorAll('[data-tour="filters"]')].map((bar) => bar.firstElementChild!)
    expect(bars).toHaveLength(2)
    for (const search of bars) {
      expect(search).toHaveClass("w-full", "sm:max-w-96")
      expect(search.className).not.toContain("flex-1")
    }
  })
})

describe("botón «Filtros» de las listas", () => {
  const filtersButton = (props: { filters?: ReactNode; sort?: ReactNode }): HTMLElement => {
    const { getByRole } = renderWithProviders(<form><FilterToolbar active={false} onClear={vi.fn()} {...props} /></form>)
    return getByRole("button", { name: "Filtros" })
  }
  const hiddenOnDesktop = (button: HTMLElement): boolean => button.closest(".sm\\:hidden") !== null

  it("si solo sirve para ordenar, no sale en pantalla ancha, donde abriría vacío", () => {
    expect(hiddenOnDesktop(filtersButton({ sort: <span>Ordenar por</span> }))).toBe(true)
  })

  it("sin filtros ni orden no existe, tampoco en celular", () => {
    const { queryByRole } = renderWithProviders(<form><FilterToolbar active onClear={vi.fn()} search={<input type="search" />} /></form>)
    expect(queryByRole("button", { name: "Filtros" })).toBeNull()
  })

  it("con filtros sale en todas", () => {
    expect(hiddenOnDesktop(filtersButton({ filters: <span>Estado</span>, sort: <span>Ordenar por</span> }))).toBe(false)
  })
})
