import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useClientFilter } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort } from "@/composables/useTableSort"

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }))

type Row = { name: string; state: string }

const ROWS: Row[] = Array.from({ length: 45 }, (_, index) => ({ name: `Fila ${String(index).padStart(2, "0")}`, state: index % 2 === 0 ? "a" : "b" }))
const searchable = (row: Row) => [row.name]
const FILTERS = { estado: { matches: (row: Row, value: string) => row.state === value } }
const COLUMNS = { name: { label: "Nombre", value: (row: Row) => row.name } }

const start = (search = ""): void => window.history.replaceState(null, "", `/tabla${search}`)

afterEach(() => start())

describe("tablas que filtran y ordenan en el navegador", () => {
  it("el buscador, el filtro, el orden y la página quedan en la dirección, igual que en las tablas del servidor", () => {
    start("?otro=1")
    const { result } = renderHook(() => {
      const filter = useClientFilter(ROWS, searchable, FILTERS, true)
      const sort = useTableSort(filter.items, COLUMNS, true)
      const pagination = useClientPagination(sort.items, 10, `${filter.criteria}|${sort.criteria}`, true)
      return { filter, sort, pagination }
    })

    act(() => result.current.filter.setValue("estado", "a"))
    act(() => result.current.sort.sortBy("name"))
    act(() => result.current.sort.sortBy("name"))
    act(() => result.current.pagination.setPage(2))

    const params = new URLSearchParams(window.location.search)
    expect(Object.fromEntries(params)).toEqual({ otro: "1", estado: "a", sort: "name", dir: "desc", page: "2" })

    act(() => result.current.filter.clear())
    expect(new URLSearchParams(window.location.search).get("estado")).toBeNull()
    expect(new URLSearchParams(window.location.search).get("page")).toBeNull()
  })

  it("al abrir una dirección con criterios, la tabla arranca como estaba", () => {
    start("?q=fila 1&estado=b&sort=name&dir=desc&page=2")
    const { result } = renderHook(() => {
      const filter = useClientFilter(ROWS, searchable, FILTERS, true)
      const sort = useTableSort(filter.items, COLUMNS, true)
      const pagination = useClientPagination(sort.items, 2, `${filter.criteria}|${sort.criteria}`, true)
      return { filter, sort, pagination }
    })

    expect(result.current.filter.search).toBe("fila 1")
    expect(result.current.filter.values.estado).toBe("b")
    expect(result.current.sort.selected).toBe("name:descending")
    expect(result.current.pagination.currentPage).toBe(2)
  })

  it("sin pedirlo (ventanas, importaciones) no toca la dirección", () => {
    start("?q=x")
    const { result } = renderHook(() => useClientFilter(ROWS, searchable, FILTERS))
    act(() => result.current.setSearch("otra"))

    expect(window.location.search).toBe("?q=x")
    expect(result.current.search).toBe("otra")
  })

  it("mientras la tabla carga (sin filas) conserva la página de la dirección", () => {
    start("?page=3")
    const { result, rerender } = renderHook(({ rows }: { rows: Row[] }) => useClientPagination(rows, 10, undefined, true), { initialProps: { rows: [] as Row[] } })
    expect(window.location.search).toBe("?page=3")

    rerender({ rows: ROWS })
    expect(result.current.currentPage).toBe(3)
  })
})
