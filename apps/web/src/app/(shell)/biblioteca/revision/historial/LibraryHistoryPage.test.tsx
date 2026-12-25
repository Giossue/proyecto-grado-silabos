import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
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
  periods: [{ id: "p1", code: "2025-2026", starts_on: "2025-09-01", ends_on: "2026-02-20", syllabi_count: 1, careers_count: 1 }],
  careers: [{ id: "c1", name: "Software", faculty: "Ciencias Administrativas", syllabi_count: 1 }],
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

const several = (): HistoryPayload => ({
  ...history(),
  periods: [{ ...history().periods[0]!, syllabi_count: 26, careers_count: 3 }],
  careers: [
    ...history().careers,
    { id: "c2", name: "Turismo", faculty: "Ciencias Administrativas", syllabi_count: 11 },
    { id: "c3", name: "Enfermería", faculty: "Ciencias de la Salud", syllabi_count: 14 },
  ],
})
const HISTORY = "/biblioteca/revision/historial"
const asked = (overrides: object) => ({ q: "", career: "", period: "p1", mine: false, page: 1, ...overrides })
const careers = () => screen.queryAllByRole("link").filter((link) => link.getAttribute("href")?.includes("career=")).map((link) => link.textContent)
const search = async (container: HTMLElement, text: string) => {
  fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: text } })
  fireEvent.submit(container.querySelector("form")!)
  await flush()
}

describe("LibraryHistoryPage", () => {
  beforeEach(() => {
    navigation.reset(`${HISTORY}?period=p1`)
    localStorage.clear()
    vi.mocked(getLibraryHistory).mockReset().mockResolvedValue(several())
  })

  it("entra por una tarjeta por período con sus fechas, sus sílabos y sus carreras", async () => {
    navigation.reset(HISTORY)
    const { container } = await mountPage()

    expect([...container.querySelectorAll("li")].map((card) => card.textContent)).toEqual(["2025-20261 sept 2025 – 20 feb 202626 sílabos · 3 carreras"])
    fireEvent.click(screen.getByText("26 sílabos"))
    expect(navigation.push).toHaveBeenCalledWith(`${HISTORY}?period=p1`)
  })

  it("dentro de un período muestra una tarjeta por facultad con sus carreras dentro, sin tabla", async () => {
    const { container } = await mountPage()

    expect(getLibraryHistory).toHaveBeenCalledWith(asked({}))
    expect([...container.querySelectorAll("h2")].map((title) => title.textContent)).toEqual(["Ciencias Administrativas", "Ciencias de la Salud"])
    expect(careers()).toEqual(["Software1 sílabo", "Turismo11 sílabos", "Enfermería14 sílabos"])
    expect(container.textContent).toContain("2 carreras · 12 sílabos")
    expect(container.querySelector("table")).toBeNull()
    expect(screen.getByRole("link", { name: /Enfermería/ }).getAttribute("href")).toBe(`${HISTORY}?period=p1&career=c3`)
  })

  it("al abrir una carrera sale su tabla, sin la columna de carrera, y deja volver a las facultades", async () => {
    navigation.reset(`${HISTORY}?period=p1&career=c1&mine=1`)
    const { container } = await mountPage()

    expect(getLibraryHistory).toHaveBeenCalledWith(asked({ career: "c1", mine: true }))
    expect(navigation.fullPath).toBe(`${HISTORY}?period=p1&career=c1&mine=1`)
    expect(container.querySelector("h1")!.textContent).toBe("Software")
    expect(container.querySelector("header")!.textContent).toContain("Software2025-2026Ciencias Administrativas")
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Asignatura", "Paralelo", "Docente", "Estado"])
    const row = container.querySelector("tbody tr")!
    expect([...row.querySelectorAll("td")].map((cell) => cell.querySelector("a")?.textContent ?? cell.textContent)).toEqual(["Álgebra Lineal", "A", "Domenica Arias", "Aprobado"])
    fireEvent.click(screen.getByRole("button", { name: "Volver a las facultades" }))
    expect(navigation.push).toHaveBeenCalledWith(`${HISTORY}?period=p1`)
  })

  it("al pulsar la fila abre la revisión", async () => {
    navigation.reset(`${HISTORY}?period=p1&career=c1`)
    const { container } = await mountPage()
    fireEvent.click(container.querySelector("tbody tr")!)

    expect(navigation.push).toHaveBeenCalledWith("/biblioteca/revision/cola/revision-1")
  })

  it("al buscar en el período salen la carrera que coincide y los sílabos de todas, con su carrera", async () => {
    const { container } = await mountPage()
    await search(container, "enfermeria")

    expect(getLibraryHistory).toHaveBeenLastCalledWith(asked({ q: "enfermeria" }))
    expect(careers()).toEqual(["Enfermería14 sílabos"])
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Asignatura", "Paralelo", "Carrera", "Docente", "Estado"])
    await search(container, "")
    expect(careers()).toHaveLength(3)
  })

  it("si la búsqueda solo coincide con una facultad, no pone debajo una tabla vacía", async () => {
    const { container } = await mountPage()
    vi.mocked(getLibraryHistory).mockResolvedValue({ ...several(), reviews: { ...several().reviews, data: [], total: 0, from: null, to: null } })
    await search(container, "salud")

    expect(careers()).toEqual(["Enfermería14 sílabos"])
    expect(container.querySelector("table")).toBeNull()
  })

  it("con una sola carrera en el período sale la tabla de una vez", async () => {
    vi.mocked(getLibraryHistory).mockResolvedValue(history())
    const { container } = await mountPage()

    expect(careers()).toEqual([])
    expect(container.querySelector("header")!.textContent).toContain("Ciencias AdministrativasSoftware")
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Asignatura", "Paralelo", "Docente", "Estado"])
    expect(screen.getByRole("button", { name: "Volver a los períodos" })).toBeTruthy()
  })

  it("con «Solo mis revisiones» y nada revisado lo explica, y al quitar el filtro vuelve a todas", async () => {
    navigation.reset(`${HISTORY}?period=p1&mine=1`)
    vi.mocked(getLibraryHistory).mockResolvedValue({ ...several(), careers: [] })
    const { container } = await mountPage()
    expect(container.textContent).toContain("No hay sílabos revisados por usted en este período")

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtros" }))
    await flush()
    expect(getLibraryHistory).toHaveBeenLastCalledWith(asked({}))
    expect(navigation.fullPath).toBe(`${HISTORY}?period=p1`)
  })

  it("un período o una carrera que ya no existe vuelve a las tarjetas", async () => {
    vi.mocked(getLibraryHistory).mockRejectedValue(new ApiError("No válido", 422, {}))
    await mountPage()

    expect(navigation.replace).toHaveBeenCalledWith(HISTORY)
  })

  it("ordena la tabla en el servidor sin ponerlo en la dirección", async () => {
    navigation.reset(`${HISTORY}?period=p1&career=c1`)
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Docente" }))
    await flush()

    expect(getLibraryHistory).toHaveBeenLastCalledWith(asked({ career: "c1", sort: "teacher", dir: "asc" }))
    expect(screen.getByRole("columnheader", { name: "Docente" }).getAttribute("aria-sort")).toBe("ascending")
    expect(navigation.fullPath).toBe(`${HISTORY}?period=p1&career=c1`)
  })

  it("«Seleccionar» sale en la tabla solo si hay aprobados, nunca en la lista de carreras", async () => {
    vi.mocked(getLibraryHistory).mockResolvedValue({ ...several(), approved: { total: 32, ids: ["syllabus-1"] } })
    const list = await mountPage()
    expect(screen.queryByRole("button", { name: "Seleccionar" })).toBeNull()
    list.unmount()

    navigation.reset(`${HISTORY}?period=p1&career=c1`)
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))
    expect(screen.getByRole("button", { name: "Descargar todos (32)" })).toBeTruthy()
    expect(screen.getByRole("checkbox", { name: "Seleccionar Álgebra Lineal, paralelo A" })).toBeTruthy()
  })
})
