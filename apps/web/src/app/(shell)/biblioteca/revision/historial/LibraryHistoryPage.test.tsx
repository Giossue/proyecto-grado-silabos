import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getLibraryHistory, type LibraryHistoryPage as HistoryPayload } from "@/api/library"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import LibraryHistoryPage from "./LibraryHistoryPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/library")>()),
  getLibraryHistory: vi.fn(),
}))

const history = (): HistoryPayload => ({
  filters: { state: null, q: null, faculty: null },
  faculties: [{ id: "f1", name: "Ciencias Administrativas" }],
  periods: [{ id: "p1", code: "2025-2026" }],
  reviews: {
    data: [{
      revision_id: "revision-1", syllabus_id: "syllabus-1", subject: "Álgebra Lineal", code: "SW-B1-002", career: "Software", period: "2025-2026",
      parallels: ["A"], teachers: ["Domenica Arias"], revision_number: 1, sent_at: "2025-11-02T10:00:00-05:00", sent_by: "Domenica Arias", signed_by: "Bibliotecaria Demo", state: "atendido", outcome: "firmado", syllabus_state: "aprobado", estado_visible: "aprobado",
    }],
    current_page: 1, last_page: 1, per_page: 20, from: 1, to: 1, total: 1,
  },
})

const mountPage = async () => {
  const view = renderWithProviders(<LibraryHistoryPage />)
  await flush()
  return view
}

describe("LibraryHistoryPage", () => {
  beforeEach(() => {
    navigation.reset("/biblioteca/revision/historial?mine=1")
    localStorage.clear()
    vi.mocked(getLibraryHistory).mockReset().mockResolvedValue(history())
  })

  it("dice qué hizo Biblioteca en cada revisión y dónde está hoy el sílabo", async () => {
    const { container } = await mountPage()

    const row = container.querySelector("tbody tr")!
    const cells = [...row.querySelectorAll("td")].map((cell) => cell.textContent)
    expect(cells.slice(-2)).toEqual(["Verificada", "Aprobado"])
  })

  it("lista los períodos terminados y respeta «Solo mis revisiones» de la URL", async () => {
    const { container } = await mountPage()

    expect(getLibraryHistory).toHaveBeenCalledWith({ q: "", faculty: "all", period: "all", mine: true, page: 1 })
    expect(navigation.fullPath).toBe("/biblioteca/revision/historial?mine=1")
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Período", "Carrera", "Docente", "Firmado por", "Mi revisión", "Estado del sílabo"])
    const row = container.querySelector("tbody tr")!
    expect(row.textContent).toContain("2025-2026")
    expect(row.textContent).toContain("Bibliotecaria Demo")
    fireEvent.click(row)
    expect(navigation.push).toHaveBeenCalledWith("/biblioteca/revision/cola/revision-1")
  })

  it("explica cuando el bibliotecario no revisó nada con esos filtros", async () => {
    vi.mocked(getLibraryHistory).mockResolvedValue({ ...history(), reviews: { ...history().reviews, data: [], total: 0, from: null, to: null } })
    const { container } = await mountPage()

    expect(container.textContent).toContain("No hay sílabos revisados por usted con estos filtros")
  })

  it("al quitar los filtros vuelve a toda la biblioteca", async () => {
    const { getByRole, container } = await mountPage()

    fireEvent.click(getByRole("button", { name: "Quitar filtros" }))
    await flush()
    expect(getLibraryHistory).toHaveBeenLastCalledWith({ q: "", faculty: "all", period: "all", mine: false, page: 1 })
    expect(navigation.fullPath).toBe("/biblioteca/revision/historial")
    expect(container.textContent).not.toContain("Quitar filtros")
  })

  it("ordena el historial completo desde el encabezado sin ponerlo en la dirección", async () => {
    navigation.reset("/biblioteca/revision/historial?mine=1")
    await mountPage()

    expect(getLibraryHistory).toHaveBeenCalledWith({ q: "", faculty: "all", period: "all", mine: true, page: 1 })
    fireEvent.click(screen.getByRole("button", { name: "Firmado por" }))
    await flush()

    fireEvent.click(screen.getByRole("button", { name: "Período" }))
    await flush()

    expect(getLibraryHistory).toHaveBeenLastCalledWith({ q: "", faculty: "all", period: "all", mine: true, sort: "period", dir: "asc", page: 1 })
    expect(screen.getByRole("columnheader", { name: "Período" }).getAttribute("aria-sort")).toBe("ascending")
    expect(screen.getByRole("columnheader", { name: "Firmado por" }).hasAttribute("aria-sort")).toBe(false)
    expect(navigation.fullPath).toBe("/biblioteca/revision/historial?mine=1")
  })

  it("sin aprobados en la lista no ofrece seleccionar", async () => {
    await mountPage()
    expect(screen.queryByRole("button", { name: "Seleccionar" })).toBeNull()
  })

  it("con aprobados, «Seleccionar» muestra las casillas y cuántos se descargan", async () => {
    vi.mocked(getLibraryHistory).mockResolvedValue({ ...history(), approved: { total: 32, ids: ["syllabus-1"] } })
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))
    expect(screen.getByRole("button", { name: "Descargar todos (32)" })).toBeTruthy()
    expect(screen.getByRole("checkbox", { name: "Seleccionar Álgebra Lineal, paralelo A" })).toBeTruthy()
  })
})
