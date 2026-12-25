import { fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { getDashboard } from "@/api/dashboard"
import { getLibraryReviews, type LibraryReviewsPage as ReviewsPayload } from "@/api/library"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import LibraryReviewsPage from "./LibraryReviewsPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/dashboard", () => ({ getDashboard: vi.fn() }))
vi.mock("@/api/library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/library")>()),
  getLibraryReviews: vi.fn(),
}))

const page = (): ReviewsPayload => ({
  filters: { state: "pendiente", q: null },
  reviews: {
    data: [{
      revision_id: "revision-2",
      syllabus_id: "syllabus-1",
      subject: "Arquitectura de Software",
      code: "SW-601",
      career: "Software",
      period: "2026-2027",
      parallels: ["A", "B"],
      teachers: ["Docente Demo"],
      revision_number: 2,
      sent_at: "2026-09-28T10:00:00-05:00",
      sent_by: "Docente Demo",
      state: "atendido",
      outcome: "devuelto",
      syllabus_state: "correccion_solicitada", estado_visible: "correccion_biblioteca",
    }],
    current_page: 1,
    last_page: 1,
    per_page: 20,
    from: 1,
    to: 1,
    total: 1,
  },
})

const mountPage = async () => {
  const view = renderWithProviders(<LibraryReviewsPage />)
  await flush()
  return view
}

describe("LibraryReviewsPage", () => {
  beforeEach(() => {
    navigation.reset("/biblioteca/revision/cola?state=pendiente")
    vi.mocked(getLibraryReviews).mockReset()
    vi.mocked(getDashboard).mockReset()
    vi.mocked(getDashboard).mockResolvedValue({
      metrics: [
        { key: "library_pending", label: "Pendiente", value: 2, suffix: null, hint: "Esperan su firma" },
        { key: "library_reviewed", label: "Revisado", value: 3, suffix: null, hint: "Ya los atendió" },
        { key: "library_approved", label: "Aprobado", value: 1, suffix: null, hint: "Con todas las firmas" },
      ],
      setup: null,
      deadline: { period: "2026-2027", starts_at: "2026-10-01", due_at: "2026-11-15", state: "active", days_until_start: 0, days_until_due: 19, convocation_id: null, classes_ended: false },
      coordination_convocation: null,
    })
  })
  afterEach(() => {
    localStorage.clear()
  })

  it("sin sílabos por revisar solo lo dice; con un filtro puesto deja quitarlo", async () => {
    const empty = { ...page(), reviews: { ...page().reviews, data: [], total: 0, from: null, to: null } }
    vi.mocked(getLibraryReviews).mockResolvedValue(empty)
    const filtered = await mountPage()
    expect(filtered.container.querySelector("tbody")!.textContent).toBe("Ningún sílabo coincide con la búsqueda")
    fireEvent.click(screen.getByRole("button", { name: "Quitar filtros" }))
    await flush()

    expect(filtered.container.textContent).toContain("No hay sílabos por revisar")
    expect(filtered.container.querySelector("form, table")).toBeNull()
  })

  it("no pone tarjetas de indicadores encima de la tabla", async () => {
    vi.mocked(getLibraryReviews).mockResolvedValue(page())
    const { container } = await mountPage()

    expect(container.textContent).not.toContain("Esperan su firma")
    expect(container.textContent).not.toContain("Con todas las firmas")
    expect(getDashboard).not.toHaveBeenCalled()
  })

  it("muestra el filtro aplicado y al quitarlo vuelve a consultar sin él", async () => {
    vi.mocked(getLibraryReviews).mockResolvedValue(page())
    await mountPage()

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtro Mi revisión: Pendiente" }))
    await flush()

    expect(getLibraryReviews).toHaveBeenLastCalledWith({ q: "", state: "all", faculty: "all", page: 1 })
    expect(screen.queryByRole("group", { name: "Filtros aplicados" })).toBeNull()
  })

  it("carga la bandeja con el filtro de la URL y nombra los estados de biblioteca", async () => {
    vi.mocked(getLibraryReviews).mockResolvedValue(page())
    const { container } = await mountPage()

    expect(getLibraryReviews).toHaveBeenCalledWith({ q: "", state: "pendiente", faculty: "all", page: 1 })
    expect(navigation.fullPath).toBe("/biblioteca/revision/cola?state=pendiente")
    const row = container.querySelectorAll("tbody tr")[0]!
    const headers = [...container.querySelectorAll("thead th")].map((header) => header.textContent)
    expect(container.querySelector("#library-search")!.getAttribute("placeholder")).toBe("Buscar por asignatura, carrera o docente")
    expect(headers).toEqual(["Facultad", "Carrera", "Asignatura", "Responsable", "Estado"])
    expect([...row.querySelectorAll("td")].slice(0, 2).map((cell) => cell.textContent)).toEqual(["—", "Software"])
    expect(row.textContent).not.toContain("SW-601")
    expect(row.textContent).toContain("Arquitectura de Software")
    expect(row.textContent).not.toContain("Sin asignar")
    expect([...row.querySelectorAll("td")][headers.indexOf("Responsable")]!.textContent).toBe("—")
    expect(row.textContent).not.toContain("A, B")
    expect(container.querySelector("h1")!.textContent).toBe("Revisiones de biblioteca - Periodo 2026-2027")
    const badge = container.querySelector('[data-slot="badge"]')
    expect(badge !== null && badge.textContent!.startsWith("Periodo")).toBe(false)
    expect(row.textContent).not.toContain("N.º")
    expect(row.textContent).toContain("Corrección solicitada")
    expect(container.querySelector('[aria-label="Historial"]')).toBeNull()

    fireEvent.click(row)
    expect(navigation.push).toHaveBeenCalledWith("/biblioteca/revision/cola/revision-2")
  })

  it("la tabla dice dónde está el sílabo y el filtro, qué hizo Biblioteca", async () => {
    const base = page()
    const item = base.reviews.data[0]!
    vi.mocked(getLibraryReviews).mockResolvedValue({ ...base, reviews: { ...base.reviews, total: 3, to: 3, data: [
      { ...item, revision_id: "r-1", state: "pendiente", outcome: null, syllabus_state: "en_revision", estado_visible: "en_biblioteca", review_stage: "biblioteca" },
      { ...item, revision_id: "r-2", state: "firmado", outcome: "firmado", syllabus_state: "en_revision", estado_visible: "pendiente_firma_docente", review_stage: "docente" },
      { ...item, revision_id: "r-3", state: "firmado", outcome: "firmado", syllabus_state: "aprobado", estado_visible: "aprobado", review_stage: null },
    ] } })
    const { container } = await mountPage()

    const states = [...container.querySelectorAll("tbody tr")].map((row) => row.querySelector("td:last-child")!.textContent)
    expect(states).toEqual(["En biblioteca", "Pendiente de firma docente", "Aprobado"])
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Mi revisión" }))
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(["Todas mis revisiones", "Pendiente", "Verificada"])
  })

  it("recuerda la facultad que cada bibliotecario eligió y la usa al volver", async () => {
    vi.mocked(getLibraryReviews).mockResolvedValue({ ...page(), faculties: [{ id: "f1", name: "Ciencias Administrativas" }, { id: "f2", name: "Ciencias de la Salud" }] })
    localStorage.setItem("silabos:biblioteca:facultad:", "f2")
    const { container } = await mountPage()

    expect(getLibraryReviews).toHaveBeenCalledWith({ q: "", state: "pendiente", faculty: "f2", page: 1 })
    expect(navigation.fullPath).toBe("/biblioteca/revision/cola?state=pendiente&faculty=f2")
    expect(container.textContent).toContain("Ciencias de la Salud")
  })

  it("si la facultad guardada ya no existe, vuelve a todas", async () => {
    localStorage.setItem("silabos:biblioteca:facultad:", "retirada")
    vi.mocked(getLibraryReviews).mockRejectedValueOnce(new ApiError("La facultad seleccionada no es válida.", 422)).mockResolvedValue(page())
    const { container } = await mountPage()

    expect(getLibraryReviews).toHaveBeenLastCalledWith({ q: "", state: "pendiente", faculty: "all", page: 1 })
    expect(localStorage.getItem("silabos:biblioteca:facultad:")).toBeNull()
    expect(container.textContent).not.toContain("no es válida")
  })

  it("ordena la bandeja desde el encabezado en el servidor y «Quitar filtros» conserva el orden", async () => {
    vi.mocked(getLibraryReviews).mockResolvedValue(page())
    await mountPage()

    fireEvent.click(screen.getByRole("button", { name: "Estado" }))
    await flush()

    expect(getLibraryReviews).toHaveBeenLastCalledWith({ q: "", state: "pendiente", faculty: "all", sort: "state", dir: "asc", page: 1 })
    expect(screen.getByRole("columnheader", { name: "Estado" }).getAttribute("aria-sort")).toBe("ascending")
    expect(navigation.fullPath).toBe("/biblioteca/revision/cola?state=pendiente")

    fireEvent.click([...document.body.querySelectorAll("button")].find((button) => button.textContent === "Quitar filtros")!)
    await flush()
    expect(getLibraryReviews).toHaveBeenLastCalledWith({ q: "", state: "all", faculty: "all", sort: "state", dir: "asc", page: 1 })
    expect(navigation.fullPath).toBe("/biblioteca/revision/cola")
  })

  it("al seleccionar solo se marcan los aprobados, y pulsar uno que no lo está no lo abre", async () => {
    const waiting = page().reviews.data[0]!
    vi.mocked(getLibraryReviews).mockResolvedValue({
      ...page(),
      approved: { total: 1, ids: ["syllabus-2"] },
      reviews: { ...page().reviews, data: [waiting, { ...waiting, revision_id: "revision-9", syllabus_id: "syllabus-2", subject: "Redes", syllabus_state: "aprobado", estado_visible: "aprobado" }] },
    })
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))

    expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"))).toEqual(["Seleccionar los sílabos aprobados de esta página", "Seleccionar Redes, paralelo A, B"])
    fireEvent.click(screen.getByText("Arquitectura de Software"))
    expect(navigation.push).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText("Redes"))
    expect(screen.getByRole("button", { name: "Descargar (1)" })).toBeTruthy()
  })
})
