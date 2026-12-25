import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getTeacherHistory, type HistorySyllabus } from "@/api/syllabi"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import TeacherHistoryPage from "./TeacherHistoryPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/syllabi", () => ({ getTeacherHistory: vi.fn() }))

const syllabus = (overrides: Partial<HistorySyllabus> = {}): HistorySyllabus => ({
  id: "s1", period: "ENERO-MAYO 2026", period_starts_on: "2026-01-12", period_ends_on: "2026-05-29", subject: "Redes", parallels: ["B"], career: "Software", faculty: "Ciencias Administrativas", state: "aprobado", estado_visible: "aprobado", ...overrides,
})

const SYLLABI = [
  syllabus(),
  syllabus({ id: "s2", subject: "Álgebra", parallels: ["A"], state: "borrador", estado_visible: "borrador" }),
  syllabus({ id: "s3", subject: "Bioquímica", career: "Enfermería", faculty: "Ciencias de la Salud" }),
  syllabus({ id: "s4", period: "AGOSTO-DICIEMBRE 2025", period_starts_on: "2025-08-04", period_ends_on: "2025-12-19", subject: "Cálculo I" }),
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
    expect([...container.querySelectorAll("li")].map((card) => card.textContent)).toEqual(["ENERO-MAYO 202612 ene 2026 – 29 may 20263 sílabos · 2 carreras", "AGOSTO-DICIEMBRE 20254 ago 2025 – 19 dic 20251 sílabo · Software"])
    expect(container.querySelector("table")).toBeNull()
    fireEvent.click(screen.getByText("3 sílabos"))
    expect(navigation.push).toHaveBeenCalledWith(PERIOD)
  })

  it("el período muestra una tarjeta por facultad con sus carreras dentro", async () => {
    navigation.reset(PERIOD)
    const { container } = await mountPage()

    expect(container.querySelector("h1")!.textContent).toBe("Período académico ENERO-MAYO 2026")
    expect([...container.querySelectorAll("h2")].map((title) => title.textContent)).toEqual(["Ciencias Administrativas", "Ciencias de la Salud"])
    expect(screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Software2 sílabos", `${PERIOD}&career=Software`],
      ["Enfermería1 sílabo", `${PERIOD}&career=Enfermer%C3%ADa`],
    ])
    expect(container.querySelector("table")).toBeNull()
    expect(screen.queryByRole("button", { name: "Seleccionar" })).toBeNull()
  })

  it("al abrir una carrera sale su tabla, sin las columnas de carrera y docente, sin texto bajo el título", async () => {
    navigation.reset(`${PERIOD}&career=Software`)
    const { container } = await mountPage()

    expect(container.querySelector("h1")!.textContent).toBe("Sílabos de Software")
    expect(container.querySelector("header")!.textContent).toBe("Volver a las facultadesSílabos de Software")
    expect([...container.querySelectorAll("thead th")].map((head) => head.textContent)).toEqual(["Asignatura", "Paralelo", "Estado"])
    expect(subjects(container)).toEqual(["Redes", "Álgebra"])
    fireEvent.click(container.querySelector("tbody tr")!)
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos/s1")
  })

  it("desde una carrera se vuelve a las facultades del período", async () => {
    navigation.reset(`${PERIOD}&career=Software`)
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Volver a las facultades" }))

    expect(navigation.push).toHaveBeenCalledWith(PERIOD)
  })

  it("con una sola carrera también sale primero la tarjeta de su facultad", async () => {
    navigation.reset("/docente/historial?period=AGOSTO-DICIEMBRE+2025")
    const { container } = await mountPage()

    expect([...container.querySelectorAll("h2")].map((title) => title.textContent)).toEqual(["Ciencias Administrativas"])
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(["Software1 sílabo"])
    expect(container.querySelector("table")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Volver a los períodos académicos" }))
    expect(navigation.push).toHaveBeenCalledWith("/docente/historial")
  })

  it("al buscar en el período salen los sílabos de todas sus carreras, con la columna Carrera", async () => {
    navigation.reset(PERIOD)
    const { container } = await mountPage()

    fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "algebra" } })
    expect(subjects(container)).toEqual(["Álgebra"])
    expect([...container.querySelectorAll("thead th")].map((head) => head.textContent)).toEqual(["Asignatura", "Paralelo", "Carrera", "Estado"])
    fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "salud" } })
    expect([...container.querySelectorAll("h2")].map((title) => title.textContent)).toEqual(["Ciencias de la Salud"])
    expect(subjects(container)).toEqual(["Bioquímica"])
    fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "nada" } })
    expect(container.textContent).toContain("Ningún sílabo coincide con la búsqueda")
  })

  it("«Seleccionar» solo deja marcar los aprobados", async () => {
    navigation.reset(`${PERIOD}&career=Software`)
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))

    expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"))).toEqual(["Seleccionar los sílabos aprobados de esta página", "Seleccionar Redes, paralelo B"])
    expect(screen.getByRole("button", { name: "Descargar todos (1)" })).toBeTruthy()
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
