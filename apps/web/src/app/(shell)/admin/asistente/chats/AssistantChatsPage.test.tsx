import { fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getAssistantChats, type AssistantChatsPage as Payload } from "@/api/assistantUsage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import AssistantChatsPage from "./AssistantChatsPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/assistantUsage", () => ({ getAssistantChats: vi.fn() }))

const chats = (): Payload => ({
  periods: [{ id: "p1", code: "2026-2027" }],
  faculties: [{ id: "f1", name: "Ciencias Administrativas" }],
  careers: [{ id: "c1", name: "Software" }],
  teacher: null,
  totals: { chats: 1, questions: 4, cost_usd: 0.0712 },
  chats: {
    data: [{ id: "chat-1", teacher: "Rosa Quintanilla", subject: "Redes", code: "SW-701", parallel: "A", career: "Software", faculty: "Ciencias Administrativas", period: "2026-2027", questions: 4, cost_usd: 0.0712, started_at: "2026-12-24T15:00:00+00:00", last_at: "2026-12-24T15:20:00+00:00", state: "silabo_reiniciado", state_reason: "cambió el docente del paralelo", state_at: "2026-12-24T16:00:00+00:00" }],
    current_page: 1, last_page: 1, per_page: 20, from: 1, to: 1, total: 1,
  },
})

const mountPage = async () => {
  const view = renderWithProviders(<AssistantChatsPage />)
  await flush()
  return view
}

describe("chats del asistente", () => {
  beforeEach(() => {
    navigation.reset("/admin/asistente/chats?career=c1")
    vi.mocked(getAssistantChats).mockReset().mockResolvedValue(chats())
  })

  it("lista cada chat con su docente, materia, carrera, período, preguntas, costo y último uso", async () => {
    const { container } = await mountPage()

    expect(getAssistantChats).toHaveBeenCalledWith({ q: "", period: "all", faculty: "all", career: "c1", teacher: "all", state: "all", page: 1 })
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Docente", "Asignatura", "Carrera", "Período", "Estado", "Preguntas", "Costo", "Último uso"])
    const row = container.querySelector("tbody tr")!
    for (const text of ["Rosa Quintanilla", "Redes", "Paralelo A", "Software", "2026-2027", "0,071 USD", "24 dic 2026"]) expect(row.textContent).toContain(text)
    expect(container.textContent).toContain("4 preguntas en 1 chat · 0,071 USD")
    expect(navigation.fullPath).toBe("/admin/asistente/chats?career=c1")
  })

  it("un chat anterior al registro del gasto lleva «—», no cero", async () => {
    const { chats: listed, ...rest } = chats()
    vi.mocked(getAssistantChats).mockResolvedValue({ ...rest, totals: { ...rest.totals, cost_usd: null }, chats: { ...listed, data: [{ ...listed.data[0]!, cost_usd: null }] } })
    const { container } = await mountPage()

    expect(container.querySelector("tbody tr")!.textContent).toContain("—")
    expect(container.querySelector("[data-usage-totals]")!.textContent).toBe("4 preguntas en 1 chat")
  })

  it("dice qué pasó con el sílabo del chat, y se puede filtrar por eso", async () => {
    navigation.reset("/admin/asistente/chats?state=silabo_reiniciado")
    const { container, getByRole } = await mountPage()

    expect(getAssistantChats).toHaveBeenCalledWith(expect.objectContaining({ state: "silabo_reiniciado" }))
    expect(getByRole("button", { name: "Quitar filtro Estado: Sílabo reiniciado" })).toBeTruthy()
    const badge = container.querySelector("tbody td[data-card-hide] button")!
    expect(badge.textContent).toBe("Sílabo reiniciado")
    fireEvent.click(badge)
    expect(navigation.push).not.toHaveBeenCalled()
    expect(navigation.fullPath).toBe("/admin/asistente/chats?state=silabo_reiniciado")
  })

  it("abre el chat al pulsar su fila, y su enlace lleva al mismo lugar", async () => {
    const { container } = await mountPage()

    expect(container.querySelector("tbody a")!.getAttribute("href")).toBe("/admin/asistente/chats/chat-1")
    fireEvent.click(container.querySelector("tbody tr")!)
    expect(navigation.push).toHaveBeenCalledWith("/admin/asistente/chats/chat-1")
  })

  it("muestra solo los de un docente cuando se llega desde su gasto, y deja quitar ese filtro", async () => {
    navigation.reset("/admin/asistente/chats?teacher=t1")
    vi.mocked(getAssistantChats).mockResolvedValue({ ...chats(), teacher: { id: "t1", name: "Rosa Quintanilla" } })
    const { getByRole } = await mountPage()

    expect(getAssistantChats).toHaveBeenCalledWith(expect.objectContaining({ teacher: "t1" }))
    fireEvent.click(getByRole("button", { name: "Quitar filtro Docente: Rosa Quintanilla" }))
    await flush()

    expect(getAssistantChats).toHaveBeenLastCalledWith(expect.objectContaining({ teacher: "all" }))
    expect(navigation.fullPath).toBe("/admin/asistente/chats")
  })

  it("al quitar los filtros vuelve a todos los chats", async () => {
    const { getByRole } = await mountPage()

    fireEvent.click(getByRole("button", { name: "Quitar filtros" }))
    await flush()

    expect(getAssistantChats).toHaveBeenLastCalledWith({ q: "", period: "all", faculty: "all", career: "all", teacher: "all", state: "all", page: 1 })
    expect(navigation.fullPath).toBe("/admin/asistente/chats")
  })
})
