import { fireEvent, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getDashboard, type Dashboard } from "@/api/dashboard"
import { getReviews, type ReviewsPage } from "@/api/reviews"
import { getSession } from "@/api/session"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import CoordinationReviewsPage from "./CoordinationReviewsPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/api/dashboard", () => ({ getDashboard: vi.fn() }))
vi.mock("@/api/career-academics", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/career-academics")>()), getMallas: vi.fn().mockResolvedValue([{ id: "m1", code: "SW-2024", modality: "presencial", cycle_count: 8, state: "vigente", subject_count: 40 }]) }))
vi.mock("@/components/ui/select", async () => (await import("@/components/domain/academic/curriculum/curriculumTestUtils")).selectStub)
vi.mock("@/api/reviews", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/reviews")>()), getReviews: vi.fn() }))
vi.mock("@/components/domain/PageFrame", () => ({
  PageFrame: ({ banner, actions, children }: { banner?: ReactNode; actions?: ReactNode; children?: ReactNode }) => (
    <div>
      {banner}
      <div className="actions">{actions}</div>
      {children}
    </div>
  ),
}))

const reviews: ReviewsPage = {
  filters: { search: "", malla: null },
  syllabi: {
    data: [{ id: "s1", revision_id: "r1", revision_number: 1, subject: "Álgebra Lineal", code: "SW-B1-002", period: "2026-2027", state: "en_revision", stage: "coordinacion", teachers: ["Domenica Arias"], submitted_at: "2026-10-27T10:00:00Z" }],
    current_page: 1, last_page: 1, per_page: 20, from: 1, to: 1, total: 1,
  },
}

const summary = (convocationId: string | null): Dashboard => ({
  metrics: [],
  setup: { title: convocationId ? "Pendientes" : "Antes de empezar", intro: "", done: 3, total: 4, started: convocationId !== null, ready: false, steps: ["curriculum", "scheduled_subjects", "parallels", "teachers"].map((key) => ({ key, label: key, hint: "", done: key !== "parallels", action: null })) },
  deadline: { period: "2026-2027", starts_at: "2026-10-26", due_at: "2026-10-30", state: "active", days_until_start: 0, days_until_due: 3, convocation_id: convocationId, classes_ended: false },
  coordination_convocation: { process_id: "p1", period: "2026-2027", convocation_id: convocationId, state: convocationId ? "en_curso" : null, process_open: true },
})

const mountPage = () => renderWithProviders(<CoordinationReviewsPage />)

describe("CoordinationReviewsPage", () => {
  beforeEach(() => {
    navigation.reset("/coordinacion/revision/cola")
    vi.mocked(getSession).mockResolvedValue({ active_role: { code: "coordinador" } } as Awaited<ReturnType<typeof getSession>>)
    vi.mocked(getReviews).mockResolvedValue(reviews)
    vi.mocked(getDashboard).mockResolvedValue(summary("c1"))
  })

  it("con el proceso abierto muestra solo la cola: sin pestañas, «Pausar» ni indicadores", async () => {
    const { container, unmount } = mountPage()
    await flush()

    expect(container.querySelector('[role="tab"]')).toBeNull()
    expect(container.textContent).not.toContain("Seguimiento")
    expect(container.textContent).not.toContain("Avance del proceso")
    expect(container.textContent).not.toContain("Pausar proceso de sílabos")
    expect(container.textContent).toContain("Álgebra Lineal")
    expect(container.textContent).toContain("27 oct 2026")
    expect(container.textContent).not.toContain("Por revisar")
    expect(container.querySelector("#review-state")).toBeNull()
    expect(container.textContent).not.toContain("Todos los estados")
    unmount()
  })

  it("sin sílabos por revisar no quedan buscador, mallas ni tabla; al buscar sin resultados, sí", async () => {
    const empty = { ...reviews, syllabi: { ...reviews.syllabi, data: [], total: 0, from: null, to: null } }
    vi.mocked(getReviews).mockResolvedValue(empty)
    const all = mountPage()
    await flush()
    expect(all.container.textContent).toBe("No hay sílabos por revisar")
    all.unmount()

    navigation.reset("/coordinacion/revision/cola?q=nada")
    const searched = mountPage()
    await flush()
    expect(searched.container.querySelector("tbody")!.textContent).toBe("Ningún sílabo coincide con la búsqueda")
    expect(searched.container.querySelector<HTMLInputElement>("#review-search")!.value).toBe("nada")
    searched.unmount()
  })

  it("Coordinación ya no abre el proceso de sílabos: no hay botón para abrirlo", async () => {
    vi.mocked(getDashboard).mockResolvedValue(summary(null))
    const { container, unmount } = mountPage()
    await flush()

    expect(container.querySelector(".actions")!.textContent).toBe("")
    expect(container.textContent).not.toContain("Abrir proceso de sílabos")
    unmount()
  })

  it("el código va en su columna y también ordena en el servidor", async () => {
    const { container } = mountPage()
    await flush()

    expect([...container.querySelectorAll("thead th")].map((head) => head.textContent)).toEqual(["Asignatura", "Código", "Docente", "Revisión", "Enviado"])
    fireEvent.click(screen.getByRole("button", { name: "Código" }))
    await flush()
    expect(getReviews).toHaveBeenLastCalledWith({ search: "", sort: "code", dir: "asc", page: 1 })
  })

  it("ordena la cola desde el encabezado en el servidor, vuelve a la página 1 y no lo pone en la dirección", async () => {
    navigation.reset("/coordinacion/revision/cola?page=2")
    mountPage()
    await flush()
    expect(getReviews).toHaveBeenLastCalledWith({ search: "", page: 2 })

    fireEvent.click(screen.getByRole("button", { name: "Enviado" }))
    await flush()
    expect(getReviews).toHaveBeenLastCalledWith({ search: "", sort: "submitted", dir: "asc", page: 1 })
    expect(screen.getByRole("columnheader", { name: "Enviado" }).getAttribute("aria-sort")).toBe("ascending")
    expect(screen.getByRole("columnheader", { name: "Asignatura" }).hasAttribute("aria-sort")).toBe(false)
    expect(navigation.fullPath).toBe("/coordinacion/revision/cola")
    expect(screen.getByRole("status").textContent).toBe("Ordenado por Enviado, ascendente, 1 fila")

    fireEvent.click(screen.getByRole("button", { name: "Enviado" }))
    await flush()
    expect(getReviews).toHaveBeenLastCalledWith({ search: "", sort: "submitted", dir: "desc", page: 1 })
    expect(screen.getByRole("columnheader", { name: "Enviado" }).getAttribute("aria-sort")).toBe("descending")
  })

  it("deja elegir una malla arriba de la tabla: la pide al servidor desde la página 1, la guarda en la dirección y «Todas las mallas» la quita", async () => {
    navigation.reset("/coordinacion/revision/cola?page=2")
    mountPage()
    await flush()

    expect(screen.getByText("Todas las mallas")).not.toBeNull()
    fireEvent.click(screen.getByText(/^Malla SW-2024 · /))
    await flush()
    expect(getReviews).toHaveBeenLastCalledWith({ search: "", malla: "m1", page: 1 })
    expect(navigation.fullPath).toBe("/coordinacion/revision/cola?malla=m1")
    fireEvent.click(screen.getByText("Todas las mallas"))
    await flush()
    expect(getReviews).toHaveBeenLastCalledWith({ search: "", page: 1 })
    expect(navigation.fullPath).toBe("/coordinacion/revision/cola")
  })
})
