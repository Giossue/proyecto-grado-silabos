import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getAssistantSpending, type AssistantSpendingPage as Payload } from "@/api/assistantUsage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import AssistantSpendingPage from "./AssistantSpendingPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/assistantUsage", () => ({ getAssistantSpending: vi.fn() }))

const spending = (extra: Partial<Payload> = {}): Payload => ({
  group: "carrera",
  periods: [{ id: "p1", code: "2026-2027" }],
  faculties: [{ id: "f1", name: "Ciencias Administrativas" }],
  careers: [{ id: "c1", name: "Software" }],
  teacher: null,
  totals: { chats: 1310, questions: 12500, cost_usd: 214.5 },
  cards: { documents: 3, cost_usd: 0.206 },
  spending: {
    data: [
      { id: "c1", name: "Software", chats: 3, questions: 10, average_usd: 0.0251, cost_usd: 0.251 },
      { id: "c2", name: "Turismo", chats: 1, questions: 2, average_usd: null, cost_usd: null },
    ],
    current_page: 1, last_page: 1, per_page: 20, from: 1, to: 2, total: 2,
  },
  ...extra,
})

const mountPage = async () => {
  const view = renderWithProviders(<AssistantSpendingPage />)
  await flush()
  return view
}
const cells = (row: Element) => [...row.querySelectorAll("td")].map((cell) => cell.textContent!.replace(cell.querySelector("[data-card-line]")?.textContent ?? "", ""))

describe("gasto del asistente", () => {
  beforeEach(() => {
    navigation.reset("/admin/asistente/gasto")
    vi.mocked(getAssistantSpending).mockReset().mockResolvedValue(spending())
  })

  it("muestra por carrera cuántos chats y preguntas hubo, el costo de cada pregunta y el total", async () => {
    const { container } = await mountPage()

    expect(getAssistantSpending).toHaveBeenCalledWith({ q: "", period: "all", faculty: "all", career: "all", teacher: "all", state: "all", group: "carrera", page: 1 })
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Carrera", "Chats", "Preguntas", "Costo por pregunta", "Costo"])
    const rows = [...container.querySelectorAll("tbody tr")]
    expect(cells(rows[0]!)).toEqual(["Software", "3", "10", "0,025 USD", "0,251 USD"])
    expect(cells(rows[1]!)).toEqual(["Turismo", "1", "2", "—", "—"])
    expect(container.textContent).toContain("12.500 preguntas en 1.310 chats · 214,500 USD")
    expect(container.textContent).toContain("Las fichas de 3 documentos de apoyo costaron 0,206 USD")
  })

  it("al pulsar una fila abre sus chats, con los filtros que ya había", async () => {
    navigation.reset("/admin/asistente/gasto?period=p1&state=silabo_eliminado")
    const { container } = await mountPage()

    fireEvent.click(container.querySelector("tbody tr")!)

    expect(navigation.push).toHaveBeenCalledWith("/admin/asistente/chats?period=p1&state=silabo_eliminado&career=c1")
  })

  it("al pulsar a un docente abre los suyos y conserva lo que se buscaba", async () => {
    navigation.reset("/admin/asistente/gasto?group=docente&q=redes")
    vi.mocked(getAssistantSpending).mockResolvedValue(spending({ group: "docente", spending: { ...spending().spending, data: [{ id: "t1", name: "Rosa Quintanilla", chats: 1, questions: 4, average_usd: 0.02, cost_usd: 0.08 }] } }))
    const { container } = await mountPage()

    fireEvent.click(container.querySelector("tbody tr")!)

    expect(navigation.push).toHaveBeenCalledWith("/admin/asistente/chats?q=redes&teacher=t1")
  })

  it("cambia de agrupación y lo deja en la dirección; un modelo no lleva a ninguna lista", async () => {
    navigation.reset("/admin/asistente/gasto?group=modelo")
    vi.mocked(getAssistantSpending).mockResolvedValue(spending({ group: "modelo", spending: { ...spending().spending, data: [{ id: "gemini:gemini-helium", name: "Gemini Helium", chats: 2, questions: 4, average_usd: 0.02, cost_usd: 0.08 }] } }))
    const { container } = await mountPage()

    expect(getAssistantSpending).toHaveBeenCalledWith(expect.objectContaining({ group: "modelo" }))
    expect(container.querySelector("thead th")!.textContent).toBe("Modelo")
    expect(navigation.fullPath).toBe("/admin/asistente/gasto?group=modelo")
    fireEvent.click(container.querySelector("tbody tr")!)
    expect(navigation.push).not.toHaveBeenCalled()
    expect(container.querySelector("tbody a")).toBeNull()
  })

  it("sin uso todavía lo dice, y no habla de fichas si no hay", async () => {
    vi.mocked(getAssistantSpending).mockResolvedValue(spending({ totals: { chats: 0, questions: 0, cost_usd: 0 }, cards: { documents: 0, cost_usd: 0 }, spending: { ...spending().spending, data: [], total: 0, from: null, to: null } }))
    const { container } = await mountPage()

    expect(container.textContent).toContain("Nadie ha usado el asistente con estos filtros")
    expect(container.textContent).not.toContain("fichas")
  })

  it("ordena desde el encabezado", async () => {
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Preguntas" }))
    await flush()
    expect(getAssistantSpending).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "questions", dir: "asc" }))
  })
})
