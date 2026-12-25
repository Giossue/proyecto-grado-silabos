import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getAssistantUsage, type AssistantUsage } from "@/api/assistantUsage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import AssistantUsagePage from "./AssistantUsagePage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/assistantUsage", () => ({ getAssistantUsage: vi.fn() }))

const usage = (periods = 1): AssistantUsage => ({
  periods: [{ id: "p1", code: "2026-2027" }, { id: "p2", code: "2025-2026" }].slice(0, periods),
  careers: [
    { id: "c1", code: "SW", name: "Software", faculty: "Ciencias Administrativas", teachers: 7, questions: 1291, documents: 4, cost_usd: 1.12, last_at: "2026-12-24T15:44:56+00:00" },
    { id: "c2", code: "EN", name: "Enfermería", faculty: "Ciencias de la Salud", teachers: 1, questions: 3, documents: 0, cost_usd: 0.01, last_at: "2026-12-20T15:44:56+00:00" },
    { id: null, code: null, name: null, faculty: null, teachers: 0, questions: 0, documents: 2, cost_usd: 0.0159, last_at: "2026-12-22T17:35:56+00:00" },
  ],
})

const mountPage = async () => {
  const view = renderWithProviders(<AssistantUsagePage />)
  await flush()
  return view
}
const names = (container: HTMLElement) => [...container.querySelectorAll("tbody tr a")].map((link) => link.textContent)

describe("uso de la IA por carrera", () => {
  beforeEach(() => {
    navigation.reset("/admin/asistente/uso")
    vi.mocked(getAssistantUsage).mockReset().mockResolvedValue(usage())
  })

  it("hay una fila por carrera, y otra para los documentos institucionales, y cada una abre su desglose", async () => {
    const { container } = await mountPage()

    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Carrera", "Facultad", "Docentes", "Preguntas", "Documentos", "Costo", "Último uso"])
    expect([...container.querySelectorAll("tbody a")].map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Software", "/admin/asistente/uso/carreras/sw"],
      ["Enfermería", "/admin/asistente/uso/carreras/en"],
      ["Institucional", "/admin/asistente/uso/carreras/institucional"],
    ])
    const [software, , institutional] = [...container.querySelectorAll("tbody tr")]
    expect([...software!.querySelectorAll("td")].slice(2).map((cell) => cell.textContent)).toEqual(["7", "1.291", "4", "1,1200 USD", "24 dic 2026"])
    expect([...institutional!.querySelectorAll("td")].slice(1).map((cell) => cell.textContent)).toEqual(["—", "—", "—", "2", "0,0159 USD", "22 dic 2026"])
    fireEvent.click(software!)
    expect(navigation.push).toHaveBeenCalledWith("/admin/asistente/uso/carreras/sw")
  })

  it("busca una carrera y se ordena desde el encabezado", async () => {
    const { container } = await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Costo" }))
    expect(names(container)).toEqual(["Enfermería", "Institucional", "Software"])

    fireEvent.change(screen.getByLabelText("Buscar carrera"), { target: { value: "enfermeria" } })
    await flush()
    expect(names(container)).toEqual(["Enfermería"])
  })

  it("abre con la facultad que venía en la dirección", async () => {
    navigation.reset("/admin/asistente/uso?facultad=Ciencias+de+la+Salud")
    const { container } = await mountPage()
    expect(names(container)).toEqual(["Enfermería"])
  })

  it("solo deja elegir el periodo si hay varios o si ya venía uno en la dirección", async () => {
    const first = await mountPage()
    expect(getAssistantUsage).toHaveBeenLastCalledWith("")
    expect(screen.queryByRole("combobox", { name: "Periodo" })).toBeNull()
    first.unmount()

    navigation.reset("/admin/asistente/uso?period=p1")
    const second = await mountPage()
    expect(getAssistantUsage).toHaveBeenLastCalledWith("p1")
    expect(screen.getByRole("combobox", { name: "Periodo" }).textContent).toBe("2026-2027")
    second.unmount()

    navigation.reset("/admin/asistente/uso")
    vi.mocked(getAssistantUsage).mockResolvedValue(usage(2))
    await mountPage()
    expect(screen.getByRole("combobox", { name: "Periodo" }).textContent).toBe("Todos los periodos")
  })

  it("dice cuando nadie lo ha usado, y si no carga deja intentarlo otra vez", async () => {
    vi.mocked(getAssistantUsage).mockResolvedValue({ periods: [], careers: [] })
    const empty = await mountPage()
    expect(empty.container.textContent).toContain("No hay uso registrado")
    empty.unmount()

    vi.mocked(getAssistantUsage).mockRejectedValueOnce(new Error("sin red")).mockResolvedValue(usage())
    const { container } = await mountPage()
    expect(container.textContent).toContain("No se pudo cargar el uso del asistente")
    fireEvent.click(screen.getByRole("button", { name: /intentar|reintentar/i }))
    await flush()
    expect(names(container)).toHaveLength(3)
  })
})
