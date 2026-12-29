import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getDashboard, getDeadline, type Dashboard, type SetupStep } from "@/api/dashboard"
import { getLibraryReviews } from "@/api/library"
import { getReviews } from "@/api/reviews"
import { getSession, type Session } from "@/api/session"
import { getTeacherSyllabi } from "@/api/syllabi"
import { getQueryClient } from "@/lib/queryClient"
import { sessionState } from "@/state/session"
import { renderWithProviders } from "@/test/render"
import { HomePending } from "./HomePending"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/syllabi", async (original) => ({ ...(await original<object>()), getTeacherSyllabi: vi.fn() }))
vi.mock("@/api/reviews", async (original) => ({ ...(await original<object>()), getReviews: vi.fn() }))
vi.mock("@/api/library", async (original) => ({ ...(await original<object>()), getLibraryReviews: vi.fn() }))
vi.mock("@/api/dashboard", async (original) => ({ ...(await original<object>()), getDashboard: vi.fn(), getDeadline: vi.fn() }))
vi.mock("@/api/session", async (original) => ({ ...(await original<object>()), getSession: vi.fn() }))

const signAs = (code: string): void => {
  const session = { user: { id: `u-${code}`, name: "Ana Pérez", email: "p@example.test", email_verified: true }, active_role: { id: `r-${code}`, code, career_id: "c", career_name: "Software" }, available_roles: [] } as unknown as Session
  vi.mocked(getSession).mockResolvedValue(session)
  sessionState.replace(session)
}
const step = (key: string, label: string, done: boolean, action: string | null = null): SetupStep => ({ key, label, hint: `Indicación de ${key}.`, done, action })
const dashboard = (steps: SetupStep[], metrics: Dashboard["metrics"] = []): Dashboard =>
  ({ metrics, setup: { title: "", intro: "", done: 0, total: steps.length, started: false, ready: false, steps }, deadline: null, coordination_convocation: null }) as Dashboard
const deadline = (state: string) => ({ deadline: { period: "2027", starts_at: "2027-03-01", due_at: "2027-03-26", state, days_until_start: 0, days_until_due: 9, convocation_id: "x", classes_ended: false } }) as Awaited<ReturnType<typeof getDeadline>>
const syllabus = (id: string, subject: string, estado_visible: string, proceso_disponibilidad = "disponible") => ({ id, subject, parallels: ["A"], estado_visible, proceso_disponibilidad })
const page = (data: object[], total = data.length) => ({ data, total, current_page: 1, last_page: 1, per_page: 20, from: 1, to: total })

const rows = (): (string | null)[] => screen.getAllByRole("link").map((link) => link.getAttribute("href"))

describe("pendientes de «Inicio»", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getQueryClient().clear()
    vi.mocked(getDashboard).mockResolvedValue(dashboard([]))
    vi.mocked(getDeadline).mockResolvedValue(deadline("active"))
  })

  it("al docente le salen solo los sílabos que esperan por él, también en pausa, y cada uno abre el suyo", async () => {
    vi.mocked(getTeacherSyllabi).mockResolvedValue({
      syllabi: page([syllabus("s1", "Algoritmos", "borrador"), syllabus("s2", "Redes", "pendiente_firma_docente", "en_pausa"), syllabus("s3", "Física", "en_coordinacion"), syllabus("s4", "Química", "borrador", "cerrado")]),
    } as never)
    signAs("docente")
    renderWithProviders(<HomePending />)

    expect(await screen.findByText("Algoritmos")).toBeTruthy()
    expect(rows()).toEqual(["/docente/mis-silabos/s1", "/docente/mis-silabos/s2"])
    expect(screen.getByText("Pendiente de firma docente")).toBeTruthy()
    expect(screen.queryByText(/Ver todos/)).toBeNull()
  })

  it("sin nada por hacer dice «Sin pendientes»", async () => {
    vi.mocked(getTeacherSyllabi).mockResolvedValue({ syllabi: page([syllabus("s3", "Física", "aprobado")]) } as never)
    signAs("docente")
    renderWithProviders(<HomePending />)
    expect(await screen.findByText("Sin pendientes")).toBeTruthy()
  })

  it("si falla la carga lo dice y deja reintentar", async () => {
    vi.mocked(getTeacherSyllabi).mockRejectedValueOnce(new Error("red")).mockResolvedValue({ syllabi: page([]) } as never)
    signAs("docente")
    renderWithProviders(<HomePending />)
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("Sin pendientes")).toBeTruthy()
  })

  it("a Coordinación le salen los sílabos por revisar, con un enlace al resto, y lo que falta configurar", async () => {
    vi.mocked(getReviews).mockResolvedValue({ filters: { search: "", malla: null }, syllabi: page(["1", "2", "3", "4", "5"].map((id) => ({ id, revision_id: `r${id}`, subject: `Materia ${id}`, teachers: ["Ana Torres"], submitted_at: "2026-12-20T15:00:00Z" })), 7) } as never)
    vi.mocked(getDashboard).mockResolvedValue(dashboard([step("curriculum", "Registrar la malla y sus materias", true), step("documents", "Subir los documentos de la carrera", false)]))
    signAs("coordinador")
    renderWithProviders(<HomePending />)

    expect(await screen.findByText("Materia 1")).toBeTruthy()
    await waitFor(() => expect(screen.getByText("Subir los documentos de la carrera")).toBeTruthy())
    expect(rows()).toEqual([...["r1", "r2", "r3", "r4"].map((id) => `/coordinacion/revision/cola/${id}`), "/coordinacion/revision/cola", "/coordinacion/proyecto-carrera/documentos-apoyo"])
    expect(screen.getByText("Ver los 7 sílabos por revisar")).toBeTruthy()
    expect(screen.queryByText("Registrar la malla y sus materias")).toBeNull()
  })

  it.each([
    ["active", true],
    ["paused", true],
    ["overdue", true],
    ["closed", false],
  ])("con el proceso en «%s», los sílabos por revisar cuentan como pendientes: %s", async (state, counted) => {
    vi.mocked(getDeadline).mockResolvedValue(deadline(state))
    vi.mocked(getReviews).mockResolvedValue({ filters: { search: "", malla: null }, syllabi: page([{ id: "1", revision_id: "r1", subject: "Álgebra", teachers: ["Ana Torres"], submitted_at: "2026-12-20T15:00:00Z" }], 6) } as never)
    vi.mocked(getDashboard).mockResolvedValue(dashboard([step("documents", "Subir los documentos de la carrera", false)]))
    signAs("docente")
    signAs("coordinador")
    renderWithProviders(<HomePending />)

    expect(await screen.findByText("Subir los documentos de la carrera")).toBeTruthy()
    expect(screen.queryByText("Álgebra") !== null).toBe(counted)
    expect(screen.queryByText("Ver los 6 sílabos por revisar") !== null).toBe(counted)
    expect(screen.queryByText("Sílabos por revisar") !== null).toBe(counted)
  })

  it("a Biblioteca le sale la bibliografía pendiente de verificar", async () => {
    vi.mocked(getLibraryReviews).mockResolvedValue({ filters: {}, reviews: page([{ revision_id: "r1", subject: "Algoritmos", career: "Software" }]) } as never)
    signAs("bibliotecario")
    renderWithProviders(<HomePending />)

    expect(within((await screen.findByText("Algoritmos")).closest("a")!).getByText("Software")).toBeTruthy()
    expect(getLibraryReviews).toHaveBeenCalledWith(expect.objectContaining({ state: "pendiente" }))
    expect(rows()).toEqual(["/biblioteca/revision/cola/r1"])
  })

  it("a Administración le salen los requisitos por completar y el avance, solo con el proceso vigente", async () => {
    const metrics = [
      { key: "progress", label: "Avance del proceso", value: 10, suffix: "%", hint: "1 de 10" },
      { key: "with_teacher", label: "Pendientes del docente", value: 5, suffix: null, hint: "3 sin iniciar" },
      { key: "in_review", label: "Pendientes de revisión", value: 0, suffix: null, hint: "Sin pendientes" },
    ]
    vi.mocked(getDashboard).mockResolvedValue(dashboard([step("documents", "Subir los documentos institucionales", false), step("process", "Abrir el proceso de sílabos", true)], metrics))
    signAs("administrador")
    const { unmount } = renderWithProviders(<HomePending />)

    expect(await screen.findByText("Subir los documentos institucionales")).toBeTruthy()
    expect(await screen.findByText("5 sílabos · 3 sin iniciar")).toBeTruthy()
    expect(rows()).toEqual(["/admin/documentos-apoyo", "/admin/periodos"])
    unmount()

    getQueryClient().clear()
    vi.mocked(getDeadline).mockResolvedValue(deadline("closed"))
    signAs("docente")
    signAs("administrador")
    renderWithProviders(<HomePending />)
    expect(await screen.findByText("Subir los documentos institucionales")).toBeTruthy()
    expect(screen.queryByText("Pendientes del docente")).toBeNull()
  })
})
