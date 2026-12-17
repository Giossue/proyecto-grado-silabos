import { fireEvent, screen, waitFor } from "@testing-library/react"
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
      syllabus_state: "correccion_solicitada",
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
    navigation.reset("/biblioteca/revisiones?state=pendiente")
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

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtro Pendiente" }))
    await flush()

    expect(getLibraryReviews).toHaveBeenLastCalledWith({ q: "", state: "all", faculty: "all", page: 1 })
    expect(screen.queryByRole("group", { name: "Filtros aplicados" })).toBeNull()
  })

  it("carga la bandeja con el filtro de la URL y nombra los estados de biblioteca", async () => {
    vi.mocked(getLibraryReviews).mockResolvedValue(page())
    const { container } = await mountPage()

    expect(getLibraryReviews).toHaveBeenCalledWith({ q: "", state: "pendiente", faculty: "all", page: 1 })
    expect(navigation.fullPath).toBe("/biblioteca/revisiones?state=pendiente")
    const row = container.querySelectorAll("tbody tr")[0]!
    const headers = [...container.querySelectorAll("thead th")].map((header) => header.textContent)
    expect(container.querySelector("#library-search")!.getAttribute("placeholder")).toBe("Buscar por asignatura, código, carrera o docente")
    expect(headers).toEqual(["Facultad", "Carrera", "Asignatura", "Responsable", "Estado"])
    expect([...row.querySelectorAll("td")].slice(0, 2).map((cell) => cell.textContent)).toEqual(["—", "Software"])
    expect(row.textContent).not.toContain("SW-601")
    expect(row.textContent).toContain("Arquitectura de Software")
    expect(row.textContent).not.toContain("Sin asignar")
    expect([...row.querySelectorAll("td")][headers.indexOf("Responsable")]!.textContent).toBe("—")
    expect(row.textContent).not.toContain("A, B")
    expect(container.querySelector("h1")!.textContent).toBe("Revisiones de biblioteca - Período 2026-2027")
    const badge = container.querySelector('[data-slot="badge"]')
    expect(badge !== null && badge.textContent!.startsWith("Período")).toBe(false)
    expect(row.textContent).not.toContain("N.º")
    expect(row.textContent).toContain("Revisado")
    expect(row.textContent).not.toContain("Corrección solicitada")
    expect(container.querySelector('[aria-label="Historial"]')!.getAttribute("href")).toBe("/biblioteca/historial")
    expect(container.querySelector('[aria-label="Historial"]')!.textContent).toBe("Historial")

    fireEvent.click(row)
    expect(navigation.push).toHaveBeenCalledWith("/biblioteca/revisiones/revision-2")
  })

  it("la tabla y el filtro de estado solo dicen «Pendiente», «Revisado» o «Aprobado»", async () => {
    const base = page()
    const item = base.reviews.data[0]!
    vi.mocked(getLibraryReviews).mockResolvedValue({ ...base, reviews: { ...base.reviews, total: 4, to: 4, data: [
      { ...item, revision_id: "r-1", state: "atendido", outcome: "firmado", syllabus_state: "borrador", review_stage: null },
      { ...item, revision_id: "r-2", state: "pendiente", outcome: null, syllabus_state: "en_revision", review_stage: "biblioteca" },
      { ...item, revision_id: "r-3", state: "atendido", outcome: "firmado", syllabus_state: "en_revision", review_stage: "docente" },
      { ...item, revision_id: "r-4", state: "firmado", outcome: "firmado", syllabus_state: "aprobado", review_stage: null },
    ] } })
    const { container } = await mountPage()

    const states = [...container.querySelectorAll("tbody tr")].map((row) => row.querySelector("td:last-child")!.textContent)
    expect(states).toEqual(["Revisado", "Pendiente", "Revisado", "Aprobado"])
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Estado" }))
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(["Todos los estados", "Pendiente", "Revisado", "Aprobado"])
  })

  it("«Revisado» dice con el teclado o el cursor por qué: falta la firma del docente o se devolvió al docente", async () => {
    const base = page()
    const item = base.reviews.data[0]!
    vi.mocked(getLibraryReviews).mockResolvedValue({ ...base, reviews: { ...base.reviews, total: 4, to: 4, data: [
      { ...item, revision_id: "r-1", state: "atendido", syllabus_state: "en_revision", library_note: "Falta la firma del docente" },
      { ...item, revision_id: "r-2", state: "atendido", syllabus_state: "correccion_solicitada", library_note: "Devuelto al docente" },
      { ...item, revision_id: "r-3", state: "pendiente", syllabus_state: "en_revision", library_note: null },
      { ...item, revision_id: "r-4", state: "firmado", syllabus_state: "aprobado", library_note: null },
    ] } })
    const { container } = await mountPage()
    const cells = [...container.querySelectorAll("tbody tr")].map((row) => row.querySelector("td:last-child")!)

    expect(cells.map((cell) => cell.querySelector('[tabindex="0"]') !== null)).toEqual([true, true, false, false])
    const [signed, returned] = cells.slice(0, 2).map((cell) => cell.querySelector<HTMLElement>('[tabindex="0"]')!)
    expect([signed!.textContent, returned!.textContent]).toEqual(["Revisado", "Revisado"])
    const actor = userEvent.setup()
    for (let step = 0; step < 40 && document.activeElement !== signed; step++) await actor.tab()
    expect(document.activeElement).toBe(signed)
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toBe("Falta la firma del docente"))
    await actor.hover(returned!)
    await waitFor(() => expect(screen.getAllByRole("tooltip").map((tooltip) => tooltip.textContent)).toContain("Devuelto al docente"))
  })

  it("recuerda la facultad que cada bibliotecario eligió y la usa al volver", async () => {
    vi.mocked(getLibraryReviews).mockResolvedValue({ ...page(), faculties: [{ id: "f1", name: "Ciencias Administrativas" }, { id: "f2", name: "Ciencias de la Salud" }] })
    localStorage.setItem("silabos:biblioteca:facultad:", "f2")
    const { container } = await mountPage()

    expect(getLibraryReviews).toHaveBeenCalledWith({ q: "", state: "pendiente", faculty: "f2", page: 1 })
    expect(navigation.fullPath).toBe("/biblioteca/revisiones?state=pendiente&faculty=f2")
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
    expect(navigation.fullPath).toBe("/biblioteca/revisiones?state=pendiente&sort=state&dir=asc")

    fireEvent.click([...document.body.querySelectorAll("button")].find((button) => button.textContent === "Quitar filtros")!)
    await flush()
    expect(getLibraryReviews).toHaveBeenLastCalledWith({ q: "", state: "all", faculty: "all", sort: "state", dir: "asc", page: 1 })
    expect(navigation.fullPath).toBe("/biblioteca/revisiones?sort=state&dir=asc")
  })
})
