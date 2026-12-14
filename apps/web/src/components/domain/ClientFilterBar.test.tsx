import { fireEvent, render, screen } from "@testing-library/react"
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

  const trigger = (): HTMLElement => document.body.querySelector<HTMLElement>("button[aria-expanded]")!
  const sheet = (): HTMLElement => document.body.querySelector<HTMLElement>('[data-slot="filter-sheet"]')!

  it("con solo orden, en pantallas anchas no hay botón de filtros: el orden va en los encabezados", () => {
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={filter} sort={sort} />)

    expect(trigger()).toHaveClass("sm:hidden")
  })

  it.each([
    ["con filtros", { filters: <span>Filtro</span> }, filter],
    ["con la búsqueda activa", {}, { ...filter, search: "x", active: true }],
  ])("%s, en pantallas anchas los filtros van agrupados en un botón «Filtros» que abre un cuadro", (_, extra, current) => {
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={current} sort={sort} {...extra} />)

    expect(trigger()).not.toHaveClass("sm:hidden")
    expect(trigger().textContent).toContain("Filtros")
    expect(sheet()).toHaveClass("sm:hidden")
    fireEvent.click(trigger())
    expect(sheet()).not.toHaveClass("sm:hidden")
    expect(sheet().dataset.state).toBe("open")
    fireEvent.click(trigger())
    expect(sheet()).toHaveClass("sm:hidden")
  })

  it("el botón cuenta los filtros que se usan, sin abrir el cuadro, y el orden no cuenta", () => {
    const used = { ...filter, active: true, values: { rol: "docente", estado: "all", carrera: "" } }
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={used} sort={sort} filters={<span>Filtro</span>} />)

    expect(trigger().textContent).toBe("Filtros1")
  })

  it("sin filtros elegidos el botón no lleva número, y las etiquetas ocultas se ven dentro del cuadro", () => {
    render(
      <ClientFilterBar
        inputId="probe-search"
        label="Buscar"
        placeholder="Buscar"
        filter={{ ...filter, values: { rol: "all" } }}
        filters={
          <label data-slot="field-label" className="sr-only">
            Rol
          </label>
        }
      />,
    )

    expect(trigger().textContent).toBe("Filtros")
    expect(sheet().className).toContain("[&_[data-slot=field-label].sr-only]:not-sr-only")
  })

  it("al pulsar fuera, el cuadro se cierra; pero si hay un desplegable abierto, ese pulsar solo cierra el desplegable", () => {
    const wide = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
    render(
      <ClientFilterBar
        inputId="probe-search"
        label="Buscar"
        placeholder="Buscar"
        filter={filter}
        filters={
          <button type="button" role="combobox" aria-expanded="true">
            Ciclo
          </button>
        }
      />,
    )
    fireEvent.click(trigger())
    fireEvent.pointerDown(document.documentElement)
    expect(sheet().dataset.state).toBe("open")

    document.body.querySelector("[role=combobox]")!.setAttribute("aria-expanded", "false")
    fireEvent.pointerDown(document.documentElement)
    expect(sheet().dataset.state).toBe("closed")
    wide.mockRestore()
  })

  it("el cuadro de filtros se cierra con Escape", () => {
    render(<ClientFilterBar inputId="probe-search" label="Buscar" placeholder="Buscar" filter={filter} sort={sort} filters={<span>Filtro</span>} />)
    fireEvent.click(trigger())
    fireEvent.keyDown(window, { key: "Escape" })
    expect(sheet().dataset.state).toBe("closed")
  })

  it("respeta el id del selector de orden cuando se indica", () => {
    render(<ClientFilterBar inputId="probe-search" sortInputId="probe-sort" label="Buscar" placeholder="Buscar" filter={filter} sort={sort} filters={<span>Filtro</span>} />)

    expect(screen.getByRole("combobox", { name: "Ordenar por" }).id).toBe("probe-sort")
  })
})
