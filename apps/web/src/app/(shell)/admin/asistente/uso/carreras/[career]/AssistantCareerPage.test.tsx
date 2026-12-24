import { fireEvent, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getAssistantCareer, getAssistantCareerSummary, type AssistantCareerSummary, type AssistantCareerUsage, type AssistantThread } from "@/api/assistantUsage"
import { ApiError } from "@/api/client"
import { navigation } from "@/test/nextNavigation"
import { NotFoundBoundary } from "@/test/notFoundBoundary"
import { flush, renderWithProviders } from "@/test/render"
import AssistantCareerPage, { type AssistantCareerView } from "./AssistantCareerPage"

const route = vi.hoisted(() => ({ career: "SW" }))
vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => route }))
vi.mock("@/api/assistantUsage", () => ({ getAssistantCareer: vi.fn(), getAssistantCareerSummary: vi.fn() }))

const software = { id: "c1", code: "SW", name: "Software", faculty: "Ciencias Administrativas" }
const thread = (extra: Partial<AssistantThread>): AssistantThread => ({
  teacher_id: "t1", teacher: "Rosa Quintanilla", parallel_id: "a", period_id: "p1", period: "2026-2027", subject: "Redes", parallel: "A", career: "Software", career_code: "SW",
  questions: 10, cost_usd: 0.04, last_at: "2026-12-24T15:00:00+00:00", ...extra,
})
const usage = (extra: Partial<AssistantCareerUsage> = {}): AssistantCareerUsage => ({
  career: software,
  threads: [
    thread({}),
    thread({ parallel_id: "b", parallel: "B", questions: 5, cost_usd: 0.02, last_at: "2026-12-20T15:00:00+00:00" }),
    thread({ teacher_id: "t2", teacher: "Ana Torres", parallel_id: "c", subject: "Álgebra", questions: 8, cost_usd: null, last_at: "2026-12-22T15:00:00+00:00" }),
  ],
  documents: [
    { id: "d1", name: "Reglamento", person: "Coordinación", period: "2026-2027", cost_usd: 0.0148, read_at: "2026-12-22T17:00:00+00:00" },
    { id: "d2", name: null, person: null, period: null, cost_usd: 0.0231, read_at: "2026-12-15T17:00:00+00:00" },
  ],
  ...extra,
})
const summary = (extra: Partial<AssistantCareerSummary> = {}): AssistantCareerSummary => ({
  career: software,
  summary: {
    range: "30", from: "2026-11-25", to: "2026-12-24", unit: "day",
    totals: { chats: 42, questions: 126, teachers: 7, cost_usd: 0.527, question_usd: 0.0037 },
    previous_usd: 0.4216,
    uses: [
      { use: "chat", name: "Chat", times: 126, average_usd: 0.002, cost_usd: 0.247 },
      { use: "documento", name: "Lectura de documentos al subirlos", times: 3, average_usd: 0.0186, cost_usd: 0.0558 },
    ],
    series: [{ date: "2026-12-24", uses: { chat: 0.02 } }],
  },
  people: [{ id: "t1", name: "Rosa Quintanilla", chats: 3, cost_usd: 0.3 }, { id: "t9", name: "Coordinación", chats: 0, cost_usd: 0.05 }, { id: null, name: "Cuenta eliminada", chats: 1, cost_usd: 0.01 }],
  ...extra,
})

const mountPage = async (view: AssistantCareerView) => {
  const page = renderWithProviders(<AssistantCareerPage view={view} />)
  await flush()
  return page
}
const headers = (container: HTMLElement) => [...container.querySelectorAll("thead th")].map((header) => header.textContent)
const firstCells = (container: HTMLElement) => [...container.querySelectorAll("tbody tr")].map((row) => [row.querySelector("a")?.textContent, ...[...row.querySelectorAll("td")].slice(1).map((cell) => cell.textContent)])
const links = (container: HTMLElement) => [...container.querySelectorAll("tbody a")].map((link) => link.getAttribute("href"))

beforeEach(() => {
  route.career = "SW"
  navigation.reset("/admin/asistente/uso/carreras/SW")
  vi.mocked(getAssistantCareer).mockReset().mockResolvedValue(usage())
  vi.mocked(getAssistantCareerSummary).mockReset().mockResolvedValue(summary())
})

describe("el uso de una carrera", () => {
  it("abre con su resumen: lo gastado, los docentes, las preguntas, los documentos y quién gasta más", async () => {
    const { container } = await mountPage("summary")

    expect(getAssistantCareerSummary).toHaveBeenCalledWith("SW", "30")
    expect(getAssistantCareer).not.toHaveBeenCalled()
    expect(container.querySelector("h1")!.textContent).toBe("Software")
    expect([...container.querySelectorAll("[data-spending-tile]")].map((tile) => [...tile.children].map((line) => line.textContent))).toEqual([
      ["Gasto", "52,7 centavos", "25 % más que en los 30 días anteriores"],
      ["Docentes que lo usaron", "7", "18 preguntas por docente"],
      ["Preguntas al asistente", "126", "0,37 centavos cada una, en 42 chats"],
      ["Documentos leídos", "3", "1,86 centavos cada uno"],
    ])
    const people = screen.getByRole("list", { name: "Quién gasta más" })
    expect(within(people).getAllByRole("listitem")).toHaveLength(3)
    expect(within(people).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/admin/asistente/uso/docentes/t1?carrera=SW"])
  })

  it("cambia de días y pasa a docentes, materias y documentos sin salir de la carrera", async () => {
    await mountPage("summary")

    expect(within(screen.getByRole("tablist", { name: "Uso de la carrera" })).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Resumen", "Docentes", "Materias", "Documentos"])
    fireEvent.mouseDown(screen.getByRole("tab", { name: "7 días" }))
    await flush()
    expect(getAssistantCareerSummary).toHaveBeenLastCalledWith("SW", "7")
    expect(window.location.search).toBe("?range=7")
    expect(screen.getByRole("link", { name: "Volver a las carreras" }).getAttribute("href")).toBe("/admin/asistente/uso")
  })

  it("junta en una fila lo que cada docente hizo en sus materias, y abre lo que preguntó", async () => {
    const { container } = await mountPage("teachers")

    expect(container.querySelector("h1")!.textContent).toBe("Docentes · Software")
    expect(headers(container)).toEqual(["Docente", "Materias", "Preguntas", "Costo", "Último uso"])
    expect(firstCells(container)).toEqual([
      ["Rosa Quintanilla", "2", "15", "6 centavos", "24 dic 2026"],
      ["Ana Torres", "1", "8", "0 centavos", "22 dic 2026"],
    ])
    expect(links(container)).toEqual(["/admin/asistente/uso/docentes/t1?carrera=SW", "/admin/asistente/uso/docentes/t2?carrera=SW"])
    fireEvent.click(container.querySelector("tbody tr")!)
    expect(navigation.push).toHaveBeenCalledWith("/admin/asistente/uso/docentes/t1?carrera=SW")
  })

  it("lista cada materia y paralelo con su docente, y abre justo esa conversación", async () => {
    const { container } = await mountPage("subjects")

    expect(headers(container)).toEqual(["Materia", "Docente", "Preguntas", "Costo", "Último uso"])
    expect(firstCells(container)).toEqual([
      ["Redes", "Rosa Quintanilla", "10", "4 centavos", "24 dic 2026"],
      ["Redes", "Rosa Quintanilla", "5", "2 centavos", "20 dic 2026"],
      ["Álgebra", "Ana Torres", "8", "—", "22 dic 2026"],
    ])
    expect(links(container)[1]).toBe("/admin/asistente/uso/docentes/t1?carrera=SW&materia=b.p1")

    fireEvent.change(screen.getByLabelText("Buscar materia o docente"), { target: { value: "ana" } })
    await flush()
    expect(firstCells(container).map(([subject]) => subject)).toEqual(["Álgebra"])
  })

  it("lista los documentos que leyó la IA, también los que ya no están", async () => {
    const { container } = await mountPage("documents")

    expect(headers(container)).toEqual(["Documento", "Quién lo subió", "Leído", "Costo"])
    const rows = [...container.querySelectorAll("tbody tr")].map((row) => row.textContent)
    for (const text of ["Reglamento", "Coordinación", "22 dic 2026", "1,48 centavos"]) expect(rows[0]).toContain(text)
    for (const text of ["Documento que ya no está", "Cuenta eliminada", "—", "2,31 centavos"]) expect(rows[1]).toContain(text)
    expect(container.querySelector("tbody a")).toBeNull()
  })

  it("solo deja filtrar por período cuando hay más de uno, y entonces lo dice en cada materia", async () => {
    const first = await mountPage("subjects")
    expect(first.container.textContent).not.toContain("2026-2027")
    first.unmount()

    vi.mocked(getAssistantCareer).mockResolvedValue(usage({ threads: [thread({}), thread({ period_id: "p0", period: "2025-2026" })] }))
    const { container } = await mountPage("subjects")
    expect(container.textContent).toContain("Paralelo A · 2025-2026")
    expect(screen.getByRole("combobox", { name: "Período" })).toBeTruthy()
  })
})

describe("los documentos institucionales, como una carrera más", () => {
  it("no llevan docentes ni materias, porque nadie pregunta desde ahí", async () => {
    route.career = "institucional"
    vi.mocked(getAssistantCareerSummary).mockResolvedValue(summary({ career: null }))
    const { container } = await mountPage("summary")

    expect(container.querySelector("h1")!.textContent).toBe("Institucional")
    expect(within(screen.getByRole("tablist", { name: "Uso de la carrera" })).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Resumen", "Documentos"])
    expect([...container.querySelectorAll("[data-spending-tile] > :first-child")].map((label) => label.textContent)).toEqual(["Gasto", "Documentos leídos"])
  })
})

it("una carrera que no existe muestra 404", async () => {
  const silent = vi.spyOn(console, "error").mockImplementation(() => undefined)
  vi.mocked(getAssistantCareer).mockRejectedValue(new ApiError("La carrera no existe.", 404))
  const { container } = renderWithProviders(<NotFoundBoundary><AssistantCareerPage view="teachers" /></NotFoundBoundary>)
  await flush(5)
  expect(container.querySelector('[data-testid="not-found"]')).not.toBeNull()
  silent.mockRestore()
})
