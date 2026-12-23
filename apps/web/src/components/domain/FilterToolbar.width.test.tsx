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
