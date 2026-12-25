import { ApiError } from "@/api/client"
import { downloadSyllabusArchive } from "@/api/documents"
import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getCoordinationHistory, type CoordinationHistoryPage as HistoryPayload } from "@/api/reviews"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import CoordinationHistoryPage from "./CoordinationHistoryPage"

vi.mock("@/api/documents", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/documents")>()), downloadSyllabusArchive: vi.fn() }))
vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/reviews", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/reviews")>()),
  getCoordinationHistory: vi.fn(),
}))

type Item = HistoryPayload["syllabi"]["data"][number]

const item = (overrides: Partial<Item>): Item => ({
  id: "syllabus-1", revision_id: "revision-1", period: "2025-2026", subject: "Arquitectura de Software", code: "SW-601",
  parallels: ["A"], estado_visible: "aprobado", author: "Docente Anterior", approved_at: "2026-02-10T15:00:00+00:00", ...overrides,
})

const history = (): HistoryPayload => ({
  filters: { q: null, period: null },
  periods: [
    { id: "p2", code: "2025-2026", starts_on: "2025-09-01", ends_on: "2026-02-20", syllabi_count: 2 },
    { id: "p1", code: "2024-2025", starts_on: "2024-09-02", ends_on: "2025-02-21", syllabi_count: 1 },
  ],
  syllabi: {
    data: [
      item({}),
      item({ id: "syllabus-2", revision_id: "revision-2", subject: "Bases de Datos", code: "SW-602", parallels: ["B"] }),
      item({ id: "syllabus-3", revision_id: "revision-3", period: "2024-2025", subject: "Redes", code: "SW-701" }),
    ],
    current_page: 1, last_page: 1, per_page: 20, from: 1, to: 3, total: 3,
  },
})

const mountPage = async () => {
  const view = renderWithProviders(<CoordinationHistoryPage />)
  await flush()
  return view
}

describe("CoordinationHistoryPage", () => {
  beforeEach(() => {
    navigation.reset("/coordinacion/revision/historial")
    vi.mocked(getCoordinationHistory).mockReset().mockResolvedValue(history())
  })

  it("entra por una tarjeta por periodo, del más reciente al más antiguo, con cuántos sílabos tiene", async () => {
    const { container } = await mountPage()

    expect(getCoordinationHistory).toHaveBeenCalledWith({ q: "", period: "all", page: 1 })
    expect([...container.querySelectorAll("li")].map((card) => card.textContent)).toEqual(["2025-20261 sept 2025 – 20 feb 20262 sílabos", "2024-20252 sept 2024 – 21 feb 20251 sílabo"])
    expect(container.querySelector("table")).toBeNull()
    expect(screen.getByRole("link", { name: "2024-2025" }).getAttribute("href")).toBe("/coordinacion/revision/historial?period=p1")
    fireEvent.click(screen.getByText("1 sílabo"))
    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/revision/historial?period=p1")
  })

  it("el buscador de las tarjetas filtra solo por periodo, sin pedir nada más", async () => {
    const { container } = await mountPage()
    const search = container.querySelector('input[type="search"]')!

    fireEvent.change(search, { target: { value: "2024" } })
    expect([...container.querySelectorAll("h2")].map((heading) => heading.textContent)).toEqual(["2024-2025"])
    fireEvent.change(search, { target: { value: "redes" } })
    expect(container.textContent).toContain("Ningún periodo coincide con la búsqueda")
    expect(getCoordinationHistory).toHaveBeenCalledTimes(1)
  })

  it("al abrir un periodo muestra su tabla, sin la columna de carrera", async () => {
    navigation.reset("/coordinacion/revision/historial?period=p2")
    const { container } = await mountPage()

    expect(getCoordinationHistory).toHaveBeenCalledWith({ q: "", period: "p2", page: 1 })
    expect(container.querySelector("h1")!.textContent).toBe("Periodo académico 2025-2026")
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Asignatura", "Paralelo", "Docente", "Estado"])
    const first = container.querySelector("tbody tr")!
    expect(first.textContent).toContain("Docente Anterior")
    fireEvent.click(first)
    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/revision/cola/revision-1")
  })

  it("«Volver a los periodos académicos» regresa a las tarjetas", async () => {
    navigation.reset("/coordinacion/revision/historial?period=p2")
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Volver a los periodos académicos" }))
    await flush()

    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/revision/historial")
    expect(screen.getByRole("link", { name: "2025-2026" })).toBeTruthy()
  })

  it("un periodo de la dirección que ya no existe vuelve a las tarjetas", async () => {
    navigation.reset("/coordinacion/revision/historial?period=viejo")
    vi.mocked(getCoordinationHistory).mockRejectedValue(new ApiError("No válido", 422, {}))
    await mountPage()

    expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revision/historial")
  })

  it("busca dentro del periodo que dice la dirección", async () => {
    navigation.reset("/coordinacion/revision/historial?q=bases&period=p1")
    const { container } = await mountPage()

    expect(getCoordinationHistory).toHaveBeenCalledWith({ q: "bases", period: "p1", page: 1 })
    expect(navigation.fullPath).toBe("/coordinacion/revision/historial?q=bases&period=p1")

    fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "redes" } })
    fireEvent.submit(container.querySelector("form")!)
    await flush()
    expect(getCoordinationHistory).toHaveBeenLastCalledWith({ q: "redes", period: "p1", page: 1 })
    expect(navigation.fullPath).toBe("/coordinacion/revision/historial?q=redes&period=p1")
  })

  it("explica cuando no hay sílabos anteriores o los filtros no encuentran nada", async () => {
    const empty = { ...history(), syllabi: { ...history().syllabi, data: [], total: 0, from: null, to: null } }
    vi.mocked(getCoordinationHistory).mockResolvedValue({ ...empty, periods: [] })
    const first = await mountPage()
    expect(first.container.textContent).toContain("No hay sílabos de periodos anteriores")
    first.unmount()

    navigation.reset("/coordinacion/revision/historial?period=p1&q=nada")
    vi.mocked(getCoordinationHistory).mockResolvedValue(empty)
    const table = await mountPage()
    expect(table.container.textContent).toContain("Ningún sílabo coincide con la búsqueda")
  })

  it("ordena la tabla en el servidor sin ponerlo en la dirección", async () => {
    navigation.reset("/coordinacion/revision/historial?period=p1&page=2")
    await mountPage()

    fireEvent.click(screen.getByRole("button", { name: "Docente" }))
    await flush()

    expect(getCoordinationHistory).toHaveBeenLastCalledWith({ q: "", period: "p1", sort: "teacher", dir: "asc", page: 1 })
    expect(screen.getByRole("columnheader", { name: "Docente" }).getAttribute("aria-sort")).toBe("ascending")
    expect(screen.getByRole("status").textContent).toBe("Ordenado por Docente, ascendente, 3 filas")
    expect(navigation.fullPath).toBe("/coordinacion/revision/historial?period=p1")
  })

  it("«Seleccionar» muestra las casillas, la fila marca en vez de abrir y se descargan solo los marcados", async () => {
    navigation.reset("/coordinacion/revision/historial?period=p2")
    vi.mocked(getCoordinationHistory).mockResolvedValue({ ...history(), approved: { total: 45, ids: ["syllabus-1", "syllabus-2", "syllabus-3"] } })
    vi.mocked(downloadSyllabusArchive).mockResolvedValue({ file: new Blob(), omitted: 0 })
    URL.createObjectURL = vi.fn(() => "blob:zip")
    URL.revokeObjectURL = vi.fn()
    await mountPage()
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0)

    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))
    expect(screen.getAllByRole("checkbox")).toHaveLength(4)
    expect(screen.getByRole("button", { name: "Descargar todos (45)" })).toBeTruthy()
    fireEvent.click(screen.getByText("Bases de Datos"))
    expect(navigation.push).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Descargar (1)" }))
    await flush()

    expect(downloadSyllabusArchive).toHaveBeenCalledWith(["syllabus-2"])
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0)
  })
})
