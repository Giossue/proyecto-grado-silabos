import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getTeacherHistory, type HistorySyllabus } from "@/api/syllabi"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import TeacherHistoryPage from "./TeacherHistoryPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/syllabi", () => ({ getTeacherHistory: vi.fn() }))

const syllabus = (overrides: Partial<HistorySyllabus> = {}): HistorySyllabus => ({
  id: "s1", period: "ENERO-MAYO 2026", subject: "Redes", parallels: ["B"], career: "Software", state: "aprobado", estado_visible: "aprobado", ...overrides,
})

const SYLLABI = [
  syllabus(),
  syllabus({ id: "s2", subject: "Álgebra", parallels: ["A"], state: "borrador", estado_visible: "borrador" }),
  syllabus({ id: "s3", subject: "Bioquímica", career: "Enfermería" }),
  syllabus({ id: "s4", period: "AGOSTO-DICIEMBRE 2025", subject: "Cálculo I" }),
]
const PERIOD = "/docente/historial?period=ENERO-MAYO+2026"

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

  it("entra por una tarjeta por período, del más reciente al más antiguo, con cuántos sílabos tiene", async () => {
    const { container } = await mountPage()

    expect([...container.querySelectorAll("h2")].map((title) => title.textContent)).toEqual(["ENERO-MAYO 2026", "AGOSTO-DICIEMBRE 2025"])
    expect([...container.querySelectorAll("li")].map((card) => card.textContent)).toEqual(["ENERO-MAYO 20263 sílabos", "AGOSTO-DICIEMBRE 20251 sílabo"])
    expect(container.querySelector("table")).toBeNull()
    fireEvent.click(screen.getByText("3 sílabos"))
    expect(navigation.push).toHaveBeenCalledWith(PERIOD)
  })

  it("dentro de un período lista solo sus sílabos, sin la columna de docente, y abre el de la fila", async () => {
    navigation.reset(PERIOD)
    const { container } = await mountPage()

    expect(container.querySelector("h1")!.textContent).toBe("Período ENERO-MAYO 2026")
    expect([...container.querySelectorAll("thead th")].map((head) => head.textContent)).toEqual(["Asignatura", "Paralelo", "Carrera", "Estado"])
    expect(subjects(container)).toEqual(["Redes", "Álgebra", "Bioquímica"])
    fireEvent.click(container.querySelector("tbody tr")!)
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos/s1")
  })

  it("busca por asignatura, respeta la carrera de la dirección y vuelve a los períodos", async () => {
    navigation.reset(`${PERIOD}&career=Software`)
    const { container } = await mountPage()
    expect(subjects(container)).toEqual(["Redes", "Álgebra"])

    fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "algebra" } })
    expect(subjects(container)).toEqual(["Álgebra"])
    fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "nada" } })
    expect(container.textContent).toContain("Ningún sílabo coincide con los filtros")
    fireEvent.click(screen.getByRole("button", { name: "Volver a los períodos" }))
    expect(navigation.push).toHaveBeenCalledWith("/docente/historial")
  })

  it("«Seleccionar» solo deja marcar los aprobados", async () => {
    navigation.reset(PERIOD)
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))

    expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"))).toEqual([
      "Seleccionar los sílabos aprobados de esta página",
      "Seleccionar Redes, paralelo B",
      "Seleccionar Bioquímica, paralelo B",
    ])
    expect(screen.getByRole("button", { name: "Descargar todos (2)" })).toBeTruthy()
  })

  it("un período que no tiene sílabos suyos vuelve a las tarjetas", async () => {
    navigation.reset("/docente/historial?period=OTRO")
    await mountPage()

    expect(navigation.replace).toHaveBeenCalledWith("/docente/historial")
  })

  it("avisa cuando todavía no hay períodos anteriores", async () => {
    vi.mocked(getTeacherHistory).mockResolvedValue({ syllabi: [] })
    const { container } = await mountPage()

    expect(container.textContent).toContain("No hay sílabos de períodos anteriores")
  })
})
