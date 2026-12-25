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
    vi.mocked(getCoordinationHistory).mockReset().mockResolvedValue(history())
  })

  it("lista los aprobados de todos los períodos en una sola tabla, sin la columna de carrera, y abre el de la fila", async () => {
    const { container } = await mountPage()

    expect(getCoordinationHistory).toHaveBeenCalledWith({ q: "", period: "all", page: 1 })
    expect(container.querySelectorAll("table")).toHaveLength(1)
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Período", "Asignatura", "Paralelo", "Docente", "Estado"])
    const rows = [...container.querySelectorAll("tbody tr")]
    expect(rows.map((row) => row.querySelector("td")!.textContent)).toEqual(["2025-2026", "2025-2026", "2024-2025"])
    expect(rows[0]!.textContent).toContain("Docente Anterior")

    fireEvent.click(rows[0]!)
    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/revision/cola/revision-1")
  })

  it("un período de la dirección que ya no existe se quita y muestra todos", async () => {
    navigation.reset("/coordinacion/revision/historial?period=viejo")
    vi.mocked(getCoordinationHistory).mockRejectedValueOnce(new ApiError("No válido", 422, {})).mockResolvedValue(history())
    await mountPage()
    await flush()

    expect(getCoordinationHistory).toHaveBeenLastCalledWith({ q: "", period: "all", page: 1 })
    expect(navigation.fullPath).toBe("/coordinacion/revision/historial")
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

  it("explica cuando no hay sílabos anteriores o los filtros no encuentran nada", async () => {
    const empty = { ...history(), syllabi: { ...history().syllabi, data: [], total: 0, from: null, to: null } }
    vi.mocked(getCoordinationHistory).mockResolvedValue({ ...empty, periods: [] })
    const first = await mountPage()
    expect(first.container.textContent).toContain("No hay sílabos de períodos anteriores")
    first.unmount()

    navigation.reset("/coordinacion/revision/historial?period=p1&q=nada")
    vi.mocked(getCoordinationHistory).mockResolvedValue(empty)
    const table = await mountPage()
    expect(table.container.textContent).toContain("Ningún sílabo coincide con los filtros")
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
