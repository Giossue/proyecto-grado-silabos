import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getAssistantBalance, getAssistantSpending, type AssistantSpendingPage as Payload } from "@/api/assistantUsage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import AssistantSpendingPage from "./AssistantSpendingPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/assistantUsage", () => ({ getAssistantSpending: vi.fn(), getAssistantBalance: vi.fn() }))

const spending = (extra: Partial<Payload> = {}): Payload => ({
  group: "carrera",
  periods: [{ id: "p1", code: "2026-2027" }],
  faculties: [{ id: "f1", name: "Ciencias Administrativas" }],
  careers: [{ id: "c1", name: "Software" }],
  teacher: null,
  totals: { chats: 1310, questions: 12500, cost_usd: 214.5 },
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
    vi.mocked(getAssistantBalance).mockReset().mockResolvedValue({ balance: { provider: "DeepSeek", amount: 1234.2, currency: "USD" } })
  })

  it("empieza por uso: en qué se va el dinero, cuántas veces y cuánto cada una, con el saldo de la cuenta", async () => {
    vi.mocked(getAssistantSpending).mockResolvedValue(
      spending({
        group: "uso",
        spending: {
          ...spending().spending,
          data: [
            { id: "chat", name: "Chat", chats: 5, questions: 11, average_usd: 0.0004, cost_usd: 0.0044 },
            { id: "documento", name: "Lectura de documentos al subirlos", chats: 0, questions: 2, average_usd: 0.011, cost_usd: 0.022 },
          ],
        },
      }),
    )
    const { container } = await mountPage()

    expect(getAssistantSpending).toHaveBeenCalledWith(expect.objectContaining({ group: "uso" }))
    expect(navigation.fullPath).toBe("/admin/asistente/gasto")
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Uso", "Chats", "Veces", "Costo por vez", "Costo"])
    const rows = [...container.querySelectorAll("tbody tr")]
    expect(cells(rows[0]!)).toEqual(["Chat", "5", "11", "menos de 0,001 USD", "0,004 USD"])
    expect(cells(rows[1]!)).toEqual(["Lectura de documentos al subirlos", "—", "2", "0,011 USD", "0,022 USD"])
    expect(container.querySelector("tbody a")).toBeNull()
    expect(container.textContent).toContain("Saldo en DeepSeek: 1.234,20 USD")
  })

  it("sin el saldo, que el proveedor puede no decir, el gasto se ve igual", async () => {
    for (const answer of [async () => ({ balance: null }), async () => Promise.reject(new Error("sin red"))]) {
      vi.mocked(getAssistantBalance).mockImplementation(answer)
      const { container, unmount } = await mountPage()
      expect(container.textContent).toContain("214,500 USD")
      expect(container.textContent).not.toContain("Saldo")
      unmount()
    }
  })

  it("una carrera que solo gastó en documentos no lleva a ningún chat", async () => {
    vi.mocked(getAssistantSpending).mockResolvedValue(spending({ spending: { ...spending().spending, data: [{ id: "c1", name: "Software", chats: 0, questions: 0, average_usd: null, cost_usd: 0.02 }] } }))
    const { container } = await mountPage()
    expect(cells(container.querySelector("tbody tr")!)).toEqual(["Software", "—", "—", "—", "0,020 USD"])
    expect(container.querySelector("tbody a")).toBeNull()
  })

  it("muestra por carrera cuántos chats y preguntas hubo, el costo de cada pregunta y el total", async () => {
    navigation.reset("/admin/asistente/gasto?group=carrera")
    const { container } = await mountPage()

    expect(getAssistantSpending).toHaveBeenCalledWith({ q: "", period: "all", faculty: "all", career: "all", teacher: "all", state: "all", group: "carrera", page: 1 })
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Carrera", "Chats", "Preguntas", "Costo por pregunta", "Costo"])
    const rows = [...container.querySelectorAll("tbody tr")]
    expect(cells(rows[0]!)).toEqual(["Software", "3", "10", "0,025 USD", "0,251 USD"])
    expect(cells(rows[1]!)).toEqual(["Turismo", "1", "2", "—", "—"])
    expect(container.textContent).toContain("12.500 preguntas en 1.310 chats · 214,500 USD")
  })

  it("al pulsar una fila abre sus chats, con los filtros que ya había", async () => {
    navigation.reset("/admin/asistente/gasto?group=carrera&period=p1&state=silabo_eliminado")
    const { container } = await mountPage()

    fireEvent.click(container.querySelector("tbody tr")!)

    expect(navigation.push).toHaveBeenCalledWith("/admin/asistente/chats?period=p1&state=silabo_eliminado&career=c1")
  })

  it("al pulsar a una persona abre los suyos y conserva lo que se buscaba", async () => {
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

  it("sin uso todavía lo dice", async () => {
    vi.mocked(getAssistantSpending).mockResolvedValue(spending({ totals: { chats: 0, questions: 0, cost_usd: 0 }, spending: { ...spending().spending, data: [], total: 0, from: null, to: null } }))
    const { container } = await mountPage()

    expect(container.textContent).toContain("No hay gasto con estos filtros")
  })

  it("ordena desde el encabezado", async () => {
    navigation.reset("/admin/asistente/gasto?group=carrera")
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Preguntas" }))
    await flush()
    expect(getAssistantSpending).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "questions", dir: "asc" }))
  })
})
