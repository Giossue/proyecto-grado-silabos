import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getTeacherHistory, type HistorySyllabus } from "@/api/syllabi"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import TeacherHistoryPage from "./TeacherHistoryPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/syllabi", () => ({ getTeacherHistory: vi.fn() }))

const syllabus = (overrides: Partial<HistorySyllabus> = {}): HistorySyllabus => ({
  id: "s1", period: "ENERO-MAYO 2026", period_ends_on: "2026-05-30", subject: "Redes", parallels: ["B"], career: "Software", state: "aprobado", estado_visible: "aprobado", ...overrides,
})

const SYLLABI = [
  syllabus(),
  syllabus({ id: "s2", subject: "Álgebra", parallels: ["A"], state: "borrador", estado_visible: "borrador" }),
  syllabus({ id: "s3", period: "AGOSTO-DICIEMBRE 2025", period_ends_on: "2025-12-20", subject: "Bioquímica", career: "Enfermería" }),
]

const mountPage = async () => {
  const view = renderWithProviders(<TeacherHistoryPage />)
  await flush()
  return view
}
const subjects = (container: HTMLElement) => [...container.querySelectorAll("tbody tr a")].map((link) => link.textContent)

describe("TeacherHistoryPage", () => {
  beforeEach(() => {
    vi.mocked(getTeacherHistory).mockReset().mockResolvedValue({ syllabi: SYLLABI })
    navigation.reset("/docente/historial")
  })

  it("lista los sílabos de todas sus carreras en una sola tabla, sin la columna de docente, y abre el de la fila", async () => {
    const { container } = await mountPage()

    expect([...container.querySelectorAll("thead th")].map((head) => head.textContent)).toEqual(["Período", "Asignatura", "Paralelo", "Carrera", "Estado"])
    expect(subjects(container)).toEqual(["Redes", "Álgebra", "Bioquímica"])
    fireEvent.click(container.querySelector("tbody tr")!)
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos/s1")
  })

  it("busca por asignatura y respeta el período y la carrera de la dirección", async () => {
    navigation.reset("/docente/historial?career=Software")
    const { container } = await mountPage()
    expect(subjects(container)).toEqual(["Redes", "Álgebra"])

    fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "algebra" } })
    expect(subjects(container)).toEqual(["Álgebra"])
    fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "nada" } })
    expect(container.textContent).toContain("Ningún sílabo coincide con los filtros")
  })

  it("ordena el período por su fecha de fin, no por su nombre", async () => {
    const { container, getByRole } = await mountPage()

    fireEvent.click(getByRole("button", { name: "Período" }))
    expect(subjects(container)).toEqual(["Bioquímica", "Redes", "Álgebra"])
    expect(getByRole("columnheader", { name: "Período" }).getAttribute("aria-sort")).toBe("ascending")
  })

  it("«Seleccionar» solo deja marcar los aprobados", async () => {
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))

    expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"))).toEqual([
      "Seleccionar los sílabos aprobados de esta página",
      "Seleccionar Redes, paralelo B, ENERO-MAYO 2026",
      "Seleccionar Bioquímica, paralelo B, AGOSTO-DICIEMBRE 2025",
    ])
    expect(screen.getByRole("button", { name: "Descargar todos (2)" })).toBeTruthy()
  })

  it("avisa cuando todavía no hay períodos anteriores", async () => {
    vi.mocked(getTeacherHistory).mockResolvedValue({ syllabi: [] })
    const { container } = await mountPage()

    expect(container.textContent).toContain("No tiene sílabos de períodos anteriores")
    expect(screen.queryByRole("button", { name: "Seleccionar" })).toBeNull()
  })
})
