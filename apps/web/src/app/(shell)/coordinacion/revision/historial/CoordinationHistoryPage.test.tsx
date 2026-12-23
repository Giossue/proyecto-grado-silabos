import { downloadSyllabusArchive } from "@/api/documents"
import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getCoordinationHistory, type CoordinationHistoryPage as HistoryPayload } from "@/api/reviews"
import { openRevisionPdf } from "@/lib/openPdf"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import CoordinationHistoryPage from "./CoordinationHistoryPage"

vi.mock("@/api/documents", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/documents")>()), downloadSyllabusArchive: vi.fn() }))
vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/reviews", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/reviews")>()),
  getCoordinationHistory: vi.fn(),
}))
vi.mock("@/lib/openPdf", () => ({ openRevisionPdf: vi.fn() }))

type Item = HistoryPayload["syllabi"]["data"][number]

const item = (overrides: Partial<Item>): Item => ({
  id: "syllabus-1", revision_id: "revision-1", period: "2025-2026", subject: "Arquitectura de Software", code: "SW-601",
  parallels: ["A"], author: "Docente Anterior", approved_at: "2026-02-10T15:00:00+00:00", ...overrides,
})

const history = (): HistoryPayload => ({
  filters: { q: null, period: null },
  periods: [{ id: "p2", code: "2025-2026", syllabi_count: 2 }, { id: "p1", code: "2024-2025", syllabi_count: 1 }],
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
    vi.mocked(openRevisionPdf).mockReset().mockResolvedValue(null)
    vi.mocked(getCoordinationHistory).mockReset().mockResolvedValue(history())
  })

  it("muestra una tarjeta por período, del más reciente al más antiguo, con cuántos sílabos tiene", async () => {
    const { container } = await mountPage()

    expect(getCoordinationHistory).toHaveBeenCalledWith({ q: "", period: "all", page: 1 })
    expect([...container.querySelectorAll("h2")].map((heading) => heading.textContent)).toEqual(["2025-2026", "2024-2025"])
    expect(container.textContent).toContain("2 sílabos aprobados")
    expect(container.textContent).toContain("1 sílabo aprobado")
    expect(container.querySelector("table")).toBeNull()
    expect(screen.getByRole("link", { name: "2024-2025" }).getAttribute("href")).toBe("/coordinacion/revision/historial?period=p1")

    fireEvent.click(screen.getByText("1 sílabo aprobado"))
    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/revision/historial?period=p1")
  })

  it("el buscador de las tarjetas filtra solo por período, sin pedir nada más", async () => {
    const { container } = await mountPage()
    const search = container.querySelector('input[type="search"]')!
    expect(search.getAttribute("placeholder")).toBe("Buscar período")

    fireEvent.change(search, { target: { value: "2024" } })
    expect([...container.querySelectorAll("h2")].map((heading) => heading.textContent)).toEqual(["2024-2025"])

    fireEvent.change(search, { target: { value: "redes" } })
    expect(container.textContent).toContain("Ningún período coincide con la búsqueda")
    expect(getCoordinationHistory).toHaveBeenCalledTimes(1)
  })

  it("al abrir un período muestra su tabla, con el autor, y deja volver a los períodos", async () => {
    navigation.reset("/coordinacion/revision/historial?period=p2")
    const { container } = await mountPage()

    expect(getCoordinationHistory).toHaveBeenCalledWith({ q: "", period: "p2", page: 1 })
    const tables = [...container.querySelectorAll("table")]
    expect(tables).toHaveLength(1)
    expect([...tables[0]!.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Asignatura", "Código", "Paralelos", "Elaborado por", "Aprobado", "PDF"])
    const first = tables[0]!.querySelector("tbody tr")!
    expect(first.textContent).toContain("Arquitectura de Software")
    expect(first.textContent).toContain("SW-601")
    expect(first.textContent).toContain("Docente Anterior")

    fireEvent.click(first)
    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/revision/cola/revision-1")
  })

  it("«Volver a los períodos» regresa a las tarjetas", async () => {
    navigation.reset("/coordinacion/revision/historial?period=p2")
    await mountPage()

    fireEvent.click(screen.getByRole("button", { name: "Volver a los períodos" }))
    await flush()
    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/revision/historial")
    expect(screen.getByRole("link", { name: "2025-2026" })).toBeTruthy()
  })

  it("«Ver PDF» abre el PDF de esa revisión sin abrir la fila", async () => {
    navigation.reset("/coordinacion/revision/historial?period=p2")
    const { container } = await mountPage()

    const buttons = container.querySelectorAll('button[aria-label="Ver PDF de Bases de Datos"]')
    expect(buttons).toHaveLength(1)
    fireEvent.click(buttons[0]!)
    await flush()
    expect(openRevisionPdf).toHaveBeenCalledWith("revision-2")
    expect(navigation.push).not.toHaveBeenCalled()
  })

  it("busca dentro del período que dice la dirección", async () => {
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

  it("explica cuando no hay períodos anteriores o la búsqueda no encuentra nada", async () => {
    const empty = { ...history(), syllabi: { ...history().syllabi, data: [], total: 0, from: null, to: null } }
    vi.mocked(getCoordinationHistory).mockResolvedValue({ ...empty, periods: [] })
    const cards = await mountPage()
    expect(cards.container.textContent).toContain("No hay sílabos aprobados de períodos anteriores")
    cards.unmount()

    navigation.reset("/coordinacion/revision/historial?period=p1&q=nada")
    vi.mocked(getCoordinationHistory).mockResolvedValue(empty)
    const table = await mountPage()
    expect(table.container.textContent).toContain("No hay sílabos aprobados con esta búsqueda")
  })

  it("ordena la tabla del período en el servidor sin ponerlo en la dirección", async () => {
    navigation.reset("/coordinacion/revision/historial?period=p1&page=2")
    await mountPage()

    fireEvent.click(screen.getByRole("button", { name: "Aprobado" }))
    await flush()

    expect(getCoordinationHistory).toHaveBeenLastCalledWith({ q: "", period: "p1", sort: "approved", dir: "asc", page: 1 })
    expect(screen.getByRole("columnheader", { name: "Aprobado" }).getAttribute("aria-sort")).toBe("ascending")
    expect(screen.getByRole("status").textContent).toBe("Ordenado por Aprobado, ascendente, 3 filas")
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
