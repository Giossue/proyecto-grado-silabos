import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TablePagination } from "@/components/domain/TablePagination"
import { renderWithProviders } from "@/test/render"

const meta = (current_page: number, last_page: number) => ({
  current_page,
  last_page,
  per_page: 10,
  from: (current_page - 1) * 10 + 1,
  to: Math.min(current_page * 10, last_page * 10),
  total: last_page * 10,
})
const pages = (): string[] => screen.queryAllByRole("button", { name: /^Ir a la página/ }).map((button) => button.textContent ?? "")

describe("TablePagination", () => {
  it("muestra el rango y las páginas vecinas con los extremos, como la SPA", () => {
    renderWithProviders(<TablePagination meta={meta(5, 10)} onPageChange={vi.fn()} />)

    expect(screen.getByText("41–50 de 100")).toBeInTheDocument()
    expect(pages()).toEqual(["1", "4", "5", "6", "10"])
    expect(screen.getByRole("button", { name: "Ir a la página 5" }).getAttribute("aria-current")).toBe("page")
    expect(screen.getByRole("navigation", { name: "Paginación de la tabla" })).toBeInTheDocument()
  })

  it("cambia de página y no ofrece ir antes de la primera", async () => {
    const onPageChange = vi.fn()
    const user = userEvent.setup()
    renderWithProviders(<TablePagination meta={meta(1, 3)} label="Paginación de notificaciones" onPageChange={onPageChange} />)

    expect(pages()).toEqual(["1", "2", "3"])
    expect((screen.getByRole("button", { name: "Página anterior" }) as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByRole("button", { name: "Página siguiente" }))
    await user.click(screen.getByRole("button", { name: "Ir a la página 1" }))
    await user.click(screen.getByRole("button", { name: "Ir a la página 3" }))

    expect(onPageChange.mock.calls).toEqual([[2], [3]])
  })

  it.each([
    ["sube al principio de la lista si quedó arriba, fuera de la vista", -900, 1],
    ["no se mueve si el principio ya se ve", 120, 0],
  ])("al cambiar de página %s; si la página cambia por un filtro, no", async (_case, top, times) => {
    const scroll = vi.fn()
    HTMLElement.prototype.scrollIntoView = scroll
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top } as DOMRect)
    const user = userEvent.setup()
    function List({ filtered }: { filtered: boolean }) {
      const [page, setPage] = useState(1)
      return (
        <div>
          <p>Buscador</p>
          <table aria-label="Materias" />
          <TablePagination meta={meta(filtered ? 1 : page, 3)} onPageChange={setPage} />
        </div>
      )
    }
    const view = renderWithProviders(<List filtered={false} />)
    await user.click(screen.getByRole("button", { name: "Página siguiente" }))
    expect(scroll).toHaveBeenCalledTimes(times)
    if (times) expect(scroll.mock.contexts[0]).toBe(screen.getByRole("table"))

    view.rerender(<List filtered />)
    expect(scroll).toHaveBeenCalledTimes(times)
    rect.mockRestore()
  })

  it("con la tabla vacía sigue a la vista", () => {
    renderWithProviders(<TablePagination meta={{ current_page: 1, last_page: 1, per_page: 10, from: null, to: null, total: 0 }} onPageChange={vi.fn()} />)

    expect(screen.getByText("0–0 de 0")).toBeInTheDocument()
    expect((screen.getByRole("button", { name: "Página siguiente" }) as HTMLButtonElement).disabled).toBe(true)
  })

  describe("en celular", () => {
    beforeEach(() => {
      vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query.includes("width < 40rem"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it("«Página 1 de 3» es un desplegable que lleva a la página que se elija", async () => {
      const onPageChange = vi.fn()
      const user = userEvent.setup()
      renderWithProviders(<TablePagination meta={meta(1, 3)} onPageChange={onPageChange} />)

      const picker = screen.getByRole("combobox", { name: "Página 1 de 3. Elegir otra página" })
      expect(picker).toHaveTextContent("Página 1 de 3")
      await user.click(picker)
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Página 1", "Página 2", "Página 3"])
      await user.click(screen.getByRole("option", { name: "Página 3" }))
      expect(onPageChange.mock.calls).toEqual([[3]])
    })

    it("con una sola página no hay nada que elegir", () => {
      renderWithProviders(<TablePagination meta={meta(1, 1)} onPageChange={vi.fn()} />)

      expect(screen.queryByRole("combobox")).toBeNull()
      expect(screen.getByText("Página 1 de 1")).toBeInTheDocument()
    })
  })
})
