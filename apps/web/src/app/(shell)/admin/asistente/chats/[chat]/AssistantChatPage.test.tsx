import { fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getAssistantChat, type AssistantAnswerUsage, type AssistantChatMessage } from "@/api/assistantUsage"
import { ApiError } from "@/api/client"
import { navigation } from "@/test/nextNavigation"
import { NotFoundBoundary } from "@/test/notFoundBoundary"
import { flush, renderWithProviders } from "@/test/render"
import AssistantChatPage from "./AssistantChatPage"

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => ({ chat: "chat-1" }) }))
vi.mock("@/api/assistantUsage", () => ({ getAssistantChat: vi.fn() }))

const usage: AssistantAnswerUsage = {
  model: "Gemini Helium", seconds: 8, cost_usd: 0.0345,
  chat: { input: 12000, cached: 4000, output: 700 }, documents: { times: 1, input: 15000, cached: 0, output: 900 }, internet: { times: 4 },
}
const message = (extra: Partial<AssistantChatMessage>): AssistantChatMessage => ({ id: "m", role: "asistente", status: "completado", content: "", error: null, created_at: "2026-12-24T15:00:00+00:00", sources: [], usage: null, ...extra })
const chat = { id: "chat-1", teacher: "Rosa Quintanilla", subject: "Redes", code: "SW-701", parallel: "A", career: "Software", faculty: "Ciencias Administrativas", period: "2026-2027", questions: 2, cost_usd: 0.0345, started_at: "2026-12-24T15:00:00+00:00", last_at: "2026-12-24T15:20:00+00:00", state: "abierto" as const, state_reason: null, state_at: null }

const mountPage = async () => {
  const view = renderWithProviders(<AssistantChatPage />)
  await flush()
  return view
}

describe("un chat del asistente visto por Administración", () => {
  beforeEach(() => {
    navigation.reset("/admin/asistente/chats/chat-1")
    vi.mocked(getAssistantChat).mockReset().mockResolvedValue({
      chat,
      messages: [
        message({ id: "q1", role: "usuario", content: "¿Cuánto pesa el examen?" }),
        message({ id: "a1", content: "El **70 %**, según el reglamento.", usage, steps: [{ tool: "ver_fichas", ok: true, detail: ["Reglamento"] }, { tool: "leer_documentos", ok: true, detail: ["Reglamento"] }] }),
        message({ id: "q2", role: "usuario", content: "¿Y la recuperación?" }),
        message({ id: "a2", status: "fallido", error: "El asistente está ocupado.", usage: { ...usage, documents: null, internet: null, cost_usd: null } }),
      ],
    })
  })

  it("dice de quién y de qué es, cuántas preguntas tuvo y cuánto costó", async () => {
    const { container } = await mountPage()

    expect(getAssistantChat).toHaveBeenCalledWith("chat-1")
    expect(container.querySelector("h1")!.textContent).toBe("Redes")
    for (const text of ["Rosa Quintanilla", "Software", "2026-2027", "Paralelo A", "2 preguntas · 0,035 USD"]) expect(container.textContent).toContain(text)
    expect(container.textContent).toContain("Volver a los chats")
  })

  it("dice qué pasó con su sílabo, cuándo y por qué, y conserva lo conversado", async () => {
    vi.mocked(getAssistantChat).mockResolvedValue({
      chat: { ...chat, state: "silabo_eliminado", state_reason: "Administración eliminó el proceso de sílabos", state_at: "2026-12-24T16:00:00+00:00" },
      messages: [message({ id: "a1", content: "El **70 %**.", usage })],
    })
    const { container } = await mountPage()

    expect(container.textContent).toMatch(/Estado:Sílabo eliminado· 24 dic 2026.*· Administración eliminó el proceso de sílabos/)
    expect(container.textContent).toContain("El 70 %.")
  })

  it("en un chat que sigue abierto solo lleva su estado", async () => {
    const { container } = await mountPage()

    expect(container.textContent).toContain("Estado:Abierto")
    expect(container.textContent).not.toContain("Sílabo eliminado")
  })

  it("muestra cada pregunta y cada respuesta con su modelo, tiempo, lo que consultó, sus tokens y su costo", async () => {
    const { container } = await mountPage()
    const [first, second] = [...container.querySelectorAll("[data-answer-usage]")]

    expect(container.querySelector("strong")!.textContent).toBe("70 %")
    expect(first!.textContent).toContain("Gemini Helium · 8 s · 0,035 USD")
    const steps = [...container.querySelectorAll<HTMLButtonElement>("[data-answer-steps] button")]
    expect(steps.map((line) => line.textContent)).toEqual(["Consulto los documentos de apoyo"])
    fireEvent.click(steps[0]!)
    expect([...container.querySelectorAll("[data-answer-steps] li")].map((item) => item.textContent)).toEqual(["Reviso las fichas de los documentos de apoyoReglamento", "Leo los documentos de apoyoReglamento"])
    expect(first!.textContent).toContain("Chat: 12.700 tokens, 4.000 de ellos en caché")
    expect(first!.textContent).toContain("Documentos: 15.900 tokens en 1 lectura")
    expect(first!.textContent).toContain("Internet: 4 consultas")
    expect(second!.textContent).not.toContain("Internet:")
    expect(second!.textContent).toContain("Gemini Helium · 8 s · —")
    expect(second!.textContent).not.toContain("Documentos:")
    expect(container.textContent).toContain("El asistente está ocupado")
  })

  it("si el chat ya no existe muestra 404", async () => {
    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.mocked(getAssistantChat).mockRejectedValue(new ApiError("El chat no existe.", 404))
    const { container } = renderWithProviders(<NotFoundBoundary><AssistantChatPage /></NotFoundBoundary>)
    await flush(5)

    expect(container.querySelector('[data-testid="not-found"]')).not.toBeNull()
    silent.mockRestore()
  })
})
