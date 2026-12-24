import { fireEvent, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getAssistantConversation, getAssistantTeacher, type AssistantAnswerUsage, type AssistantChatMessage, type AssistantConversationChat, type AssistantThread } from "@/api/assistantUsage"
import { ApiError } from "@/api/client"
import { navigation } from "@/test/nextNavigation"
import { NotFoundBoundary } from "@/test/notFoundBoundary"
import { flush, renderWithProviders } from "@/test/render"
import AssistantTeacherPage from "./AssistantTeacherPage"

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => ({ teacher: "t1" }) }))
vi.mock("@/api/assistantUsage", () => ({ getAssistantTeacher: vi.fn(), getAssistantConversation: vi.fn() }))

const usage: AssistantAnswerUsage = {
  model: "Gemini Helium", seconds: 8, cost_usd: 0.0345,
  chat: { input: 12000, cached: 4000, output: 700 }, documents: { times: 1, input: 15000, cached: 0, output: 900 }, internet: { times: 4 },
}
const thread = (extra: Partial<AssistantThread>): AssistantThread => ({
  teacher_id: "t1", teacher: "Rosa Quintanilla", parallel_id: "a", period_id: "p1", period: "2026-2027", subject: "Redes", parallel: "A", career: "Software", career_code: "SW",
  questions: 2, cost_usd: 0.0345, last_at: "2026-12-24T15:20:00+00:00", ...extra,
})
const message = (extra: Partial<AssistantChatMessage>): AssistantChatMessage => ({ id: "m", role: "asistente", status: "completado", content: "", error: null, created_at: "2026-12-24T15:00:00+00:00", sources: [], usage: null, ...extra })
const chat = (extra: Partial<AssistantConversationChat>): AssistantConversationChat => ({ id: "c1", started_at: "2026-12-20T15:00:00+00:00", state: "abierto", state_reason: null, state_at: null, messages: [], ...extra })

const mountPage = async () => {
  const view = renderWithProviders(<AssistantTeacherPage />)
  await flush()
  return view
}
const dividers = (container: HTMLElement) => [...container.querySelectorAll("[data-chat-divider]")].map((line) => line.textContent)
const chosen = () => within(screen.getByRole("list", { name: "" })).queryAllByRole("button", { current: true })

describe("lo que un docente preguntó al asistente", () => {
  beforeEach(() => {
    navigation.reset("/admin/asistente/uso/docentes/t1?carrera=SW")
    vi.mocked(getAssistantTeacher).mockReset().mockResolvedValue({
      teacher: { id: "t1", name: "Rosa Quintanilla" },
      threads: [thread({ parallel_id: "z", subject: "Anatomía", career: "Enfermería", career_code: "EN" }), thread({}), thread({ parallel_id: "b", parallel: "B", subject: "Álgebra", cost_usd: null })],
    })
    vi.mocked(getAssistantConversation).mockReset().mockResolvedValue({
      chats: [
        chat({ state: "silabo_eliminado", state_reason: "Administración eliminó el proceso de sílabos", state_at: "2026-12-21T16:00:00+00:00", messages: [message({ id: "q0", role: "usuario", content: "¿De antes?" }), message({ id: "a0", content: "De antes." })] }),
        chat({
          id: "c2", started_at: "2026-12-24T15:00:00+00:00",
          messages: [
            message({ id: "q1", role: "usuario", content: "¿Cuánto pesa el examen?" }),
            message({ id: "a1", content: "El **70 %**, según el reglamento.", usage, steps: [{ tool: "ver_fichas", ok: true, detail: ["Reglamento"] }, { tool: "leer_documentos", ok: true, detail: ["Reglamento"] }] }),
            message({ id: "q2", role: "usuario", content: "¿Y la recuperación?" }),
            message({ id: "a2", status: "fallido", error: "El asistente está ocupado.", usage: { ...usage, documents: null, internet: null, cost_usd: null } }),
          ],
        }),
      ],
    })
  })

  it("dice cuánto preguntó y costó en total, y abre la primera materia de la carrera de donde se viene", async () => {
    const { container } = await mountPage()

    expect(container.querySelector("h1")!.textContent).toBe("Rosa Quintanilla")
    expect(container.textContent).toContain("6 preguntas en 3 materias · 6,9 centavos")
    expect(getAssistantConversation).toHaveBeenCalledExactlyOnceWith("t1", "a", "p1")
    expect(screen.getByRole("link", { name: "Volver a la carrera" }).getAttribute("href")).toBe("/admin/asistente/uso/carreras/sw/docentes")
  })

  it("al elegir otra materia muestra la suya y la deja en la dirección, que también sirve para abrirla", async () => {
    const first = await mountPage()
    fireEvent.click(screen.getByRole("button", { name: /Álgebra/ }))
    await flush()
    expect(getAssistantConversation).toHaveBeenLastCalledWith("t1", "b", "p1")
    expect(window.location.search).toBe("?carrera=SW&materia=b.p1")
    first.unmount()

    navigation.reset("/admin/asistente/uso/docentes/t1?materia=z.p1")
    await mountPage()
    expect(getAssistantConversation).toHaveBeenLastCalledWith("t1", "z", "p1")
    expect(chosen().map((button) => button.textContent)).toEqual([expect.stringContaining("Anatomía")])
    expect(screen.getByRole("link", { name: "Volver a las carreras" }).getAttribute("href")).toBe("/admin/asistente/uso")
  })

  it("junta los chats de la materia: dice dónde empieza cada uno y qué pasó con el sílabo del anterior", async () => {
    const { container } = await mountPage()

    expect(dividers(container)).toEqual(["20 dic 2026", "Administración eliminó el proceso de sílabos · 21 dic 2026", "Chat nuevo · 24 dic 2026"])
    expect(container.textContent).toContain("¿De antes?")
    expect(container.querySelector('[data-tour="assistant-conversation"]')!.textContent).toContain("Abierto")
  })

  it("muestra cada pregunta y cada respuesta con su modelo, tiempo, lo que consultó, sus tokens y su costo", async () => {
    const { container } = await mountPage()
    const [first, second] = [...container.querySelectorAll("[data-answer-usage]")]

    expect(container.querySelector("strong")!.textContent).toBe("70 %")
    expect(first!.textContent).toContain("Gemini Helium · 8 s · 3,45 centavos")
    const steps = [...container.querySelectorAll<HTMLButtonElement>("[data-answer-steps] button")]
    expect(steps.map((line) => line.textContent)).toEqual(["Consulto los documentos de apoyo"])
    fireEvent.click(steps[0]!)
    expect([...container.querySelectorAll("[data-answer-steps] li")].map((item) => item.textContent)).toEqual(["Reviso las fichas de los documentos de apoyoReglamento", "Leo los documentos de apoyoReglamento"])
    expect(first!.textContent).toContain("Chat: 12.700 tokens, 4.000 de ellos en caché")
    expect(first!.textContent).toContain("Documentos: 15.900 tokens en 1 lectura")
    expect(first!.textContent).toContain("Internet: 4 consultas")
    expect(second!.textContent).toContain("Gemini Helium · 8 s · —")
    expect(second!.textContent).not.toMatch(/Internet:|Documentos:/)
    expect(container.textContent).toContain("El asistente está ocupado")
  })

  it("si la conversación no carga lo dice sin perder la lista de materias", async () => {
    vi.mocked(getAssistantConversation).mockRejectedValue(new Error("sin red"))
    const { container } = await mountPage()
    expect(container.textContent).toContain("No se pudo cargar la conversación")
    expect(screen.getByRole("button", { name: /Álgebra/ })).toBeTruthy()
  })

  it("quien no lo ha usado lo dice, y quien no existe muestra 404", async () => {
    vi.mocked(getAssistantTeacher).mockResolvedValue({ teacher: { id: "t1", name: "Rosa Quintanilla" }, threads: [] })
    const { container, unmount } = await mountPage()
    expect(container.textContent).toContain("No ha usado el asistente")
    expect(getAssistantConversation).not.toHaveBeenCalled()
    unmount()

    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.mocked(getAssistantTeacher).mockRejectedValue(new ApiError("El docente no existe.", 404))
    const missing = renderWithProviders(<NotFoundBoundary><AssistantTeacherPage /></NotFoundBoundary>)
    await flush(5)
    expect(missing.container.querySelector('[data-testid="not-found"]')).not.toBeNull()
    silent.mockRestore()
  })
})
