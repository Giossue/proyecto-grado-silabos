import { fireEvent, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getAssistantBalance, getAssistantSpending, getAssistantSpendingSummary, type AssistantSpendingPage as Listing, type AssistantSpendingSummary } from "@/api/assistantUsage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import AssistantSpendingPage from "./AssistantSpendingPage"
import { colorOf, decimalsFor, formatSpent, inChartOrder } from "./spendingDisplay"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/assistantUsage", () => ({ getAssistantSpending: vi.fn(), getAssistantSpendingSummary: vi.fn(), getAssistantBalance: vi.fn() }))

const listing = (extra: Partial<Listing> = {}): Listing => ({
  group: "carrera",
  spending: {
    data: [
      { id: "c1", code: "SW", name: "Software", chats: 3, questions: 10, average_usd: 0.0251, cost_usd: 1.251 },
      { id: null, code: null, name: "Institucional", chats: 0, questions: 0, average_usd: null, cost_usd: 0.02 },
    ],
    current_page: 1, last_page: 1, per_page: 20, from: 1, to: 2, total: 2,
  },
  ...extra,
})
const summary = (extra: Partial<AssistantSpendingSummary> = {}): AssistantSpendingSummary => ({
  range: "30", from: "2026-11-25", to: "2026-12-24", unit: "day",
  totals: { chats: 42, questions: 1260, teachers: 7, cost_usd: 0.534, question_usd: 0.0037 },
  previous_usd: 0.43,
  uses: [
    { use: "chat", name: "Chat", times: 126, average_usd: 0.002, cost_usd: 0.247 },
    { use: "documento", name: "Procesamiento de documentos", times: 4, average_usd: 0.0156, cost_usd: 0.0624 },
  ],
  series: [{ date: "2026-12-23", uses: {} }, { date: "2026-12-24", uses: { chat: 0.02, documento: 0.0148 } }],
  ...extra,
})

const mountPage = async () => {
  const view = renderWithProviders(<AssistantSpendingPage />)
  await flush()
  return view
}
const tiles = (container: HTMLElement) => [...container.querySelectorAll("[data-spending-tile]")].map((tile) => [...tile.children].map((line) => line.textContent))
const cells = (row: Element) => [...row.querySelectorAll("td")].map((cell) => cell.textContent!.replace(cell.querySelector("[data-card-line]")?.textContent ?? "", ""))

describe("gasto del asistente", () => {
  beforeEach(() => {
    navigation.reset("/admin/asistente/gasto")
    vi.mocked(getAssistantSpending).mockReset().mockResolvedValue(listing())
    vi.mocked(getAssistantSpendingSummary).mockReset().mockResolvedValue(summary())
    vi.mocked(getAssistantBalance).mockReset().mockResolvedValue({ balance: { provider: "DeepSeek", amount: 9.32, currency: "USD", days: 75 } })
  })

  it("resume los últimos 30 días: lo gastado frente a los anteriores, el saldo y para cuánto alcanza, las preguntas y los documentos", async () => {
    const { container } = await mountPage()

    expect(getAssistantSpendingSummary).toHaveBeenCalledWith("30")
    expect(getAssistantSpending).toHaveBeenCalledWith({ range: "30", group: "carrera", page: 1 })
    expect(tiles(container)).toEqual([
      ["Gasto", "0,53 USD", "24 % más que en los 30 días anteriores"],
      ["Saldo en DeepSeek", "9,32 USD", "Duración estimada: 75 días"],
      ["Preguntas", "1.260", "0,0037 USD por pregunta · 42 chats"],
      ["Documentos procesados", "4", "0,0156 USD por documento"],
    ])
    expect(container.querySelector('input[type="search"]')).toBeNull()
  })

  it("mientras consulta el saldo lo dice, sin meter un bloque dentro de un párrafo", async () => {
    vi.mocked(getAssistantBalance).mockReturnValue(new Promise(() => undefined))
    const { container } = await mountPage()
    expect(tiles(container)[1]).toEqual(["Saldo", "", "Consultando…"])
    expect(container.querySelector("p div")).toBeNull()
  })

  it("dice con palabras cada caso del resumen", async () => {
    const cases: [Partial<AssistantSpendingSummary>, Awaited<ReturnType<typeof getAssistantBalance>>, string[]][] = [
      [{ previous_usd: 1.068 }, { balance: null }, ["50 % menos que en los 30 días anteriores", "Dato no disponible"]],
      [{ previous_usd: null }, { balance: { provider: "DeepSeek", amount: 1, currency: "USD", days: 5 } }, ["Sin gasto en los 30 días anteriores", "Duración estimada: 5 días. Se recomienda recargar"]],
      [{ range: "todo", previous_usd: null }, { balance: { provider: "DeepSeek", amount: 900, currency: "USD", days: 4000 } }, ["Desde el 25 nov 2026", "Duración estimada: más de un año"]],
      [{ uses: [], series: [], totals: { chats: 0, questions: 0, teachers: 0, cost_usd: 0, question_usd: null } }, { balance: { provider: "DeepSeek", amount: 9, currency: "USD", days: null } }, ["Sin gasto para estimar su duración", "Sin preguntas registradas", "Sin documentos registrados", "No hay gasto registrado"]],
    ]
    for (const [given, balance, texts] of cases) {
      vi.mocked(getAssistantSpendingSummary).mockResolvedValue(summary(given))
      vi.mocked(getAssistantBalance).mockResolvedValue(balance)
      const { container, unmount } = await mountPage()
      for (const text of texts) expect(container.textContent).toContain(text)
      unmount()
    }
  })

  it("sin ningún gasto quedan el resumen y una sola caja, sin gráficas ni tabla", async () => {
    const nothing = await getAssistantSpending()
    vi.mocked(getAssistantSpending).mockResolvedValue({ ...nothing, spending: { ...nothing.spending, data: [], total: 0, from: null, to: null } })
    vi.mocked(getAssistantSpendingSummary).mockResolvedValue(summary({ uses: [], series: [] }))
    const { container } = await mountPage()

    expect(tiles(container)).not.toHaveLength(0)
    expect(container.querySelectorAll('[data-slot="empty"]')).toHaveLength(1)
    expect(container.textContent).toContain("No hay gasto en estas fechas")
    expect(container.querySelector("table, [data-tour=spending-chart], [data-tour=spending-uses]")).toBeNull()
  })

  it("la gráfica dice de qué color es cada uso y, para quien no la ve, cuánto se gastó cada día", async () => {
    await mountPage()

    expect(within(screen.getByRole("list", { name: "Usos" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Chat", "Procesamiento de documentos"])
    expect(within(screen.getByRole("list", { name: "Gasto de cada día" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "jueves, 24 de diciembre: 0,0348 USD (Chat, 0,0200 USD; Procesamiento de documentos, 0,0148 USD)",
    ])
  })

  it("dice en qué se va el dinero, cuántas veces y cuánto cuesta cada una", async () => {
    await mountPage()
    expect(within(screen.getByRole("list", { name: "Gasto por uso" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Chat0,2470 USD126 usos · 0,002 USD por uso",
      "Procesamiento de documentos0,0624 USD4 usos · 0,0156 USD por uso",
    ])
  })

  it("muestra quién gasta más, de donde se abre su uso, y el detalle con los mismos decimales en cada columna", async () => {
    const { container } = await mountPage()

    const top = screen.getByRole("list", { name: "Mayor gasto" })
    expect(within(top).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([["Software", "/admin/asistente/uso/carreras/sw"], ["Institucional", "/admin/asistente/uso/carreras/institucional"]])
    expect([...container.querySelectorAll("thead th")].map((header) => header.textContent)).toEqual(["Carrera", "Chats", "Preguntas", "Costo por pregunta", "Costo"])
    const rows = [...container.querySelectorAll("tbody tr")]
    expect(cells(rows[0]!)).toEqual(["Software", "3", "10", "0,0251 USD", "1,2510 USD"])
    expect(cells(rows[1]!)).toEqual(["Institucional", "—", "—", "—", "0,0200 USD"])
    fireEvent.click(rows[0]!)
    expect(navigation.push).toHaveBeenCalledWith("/admin/asistente/uso/carreras/sw")
  })

  it.each([
    ["docente", { id: "t1", name: "Rosa", chats: 2 }, "/admin/asistente/uso/docentes/t1"],
    ["docente", { id: "t2", name: "Quien solo subió documentos", chats: 0 }, null],
    ["periodo", { id: "p1", name: "2026-2027", chats: 2 }, "/admin/asistente/uso?period=p1"],
    ["facultad", { id: "f1", name: "Ciencias Administrativas", chats: 2 }, "/admin/asistente/uso?facultad=Ciencias+Administrativas"],
    ["periodo", { id: null, name: "Sin periodo", chats: 0 }, null],
  ] as const)("agrupado por %s, «$1.name» abre lo suyo o nada", async (group, item, href) => {
    navigation.reset(`/admin/asistente/gasto?group=${group}`)
    vi.mocked(getAssistantSpending).mockResolvedValue(listing({ group, spending: { ...listing().spending, data: [{ code: null, questions: 1, average_usd: 0.01, cost_usd: 0.01, ...item }], total: 1 } }))
    const { container } = await mountPage()
    expect(container.querySelector("tbody a")?.getAttribute("href") ?? null).toBe(href)
  })

  it("cambia de días con las pestañas y lo deja en la dirección", async () => {
    await mountPage()
    fireEvent.mouseDown(screen.getByRole("tab", { name: "7 días" }))
    await flush()

    expect(getAssistantSpendingSummary).toHaveBeenLastCalledWith("7")
    expect(getAssistantSpending).toHaveBeenLastCalledWith({ range: "7", group: "carrera", page: 1 })
    expect(navigation.fullPath).toBe("/admin/asistente/gasto?range=7")
  })

  it("abre como dice la dirección, y un modelo no lleva a ninguna lista", async () => {
    navigation.reset("/admin/asistente/gasto?group=modelo&range=todo")
    vi.mocked(getAssistantSpending).mockResolvedValue(listing({ group: "modelo", spending: { ...listing().spending, data: [{ id: "deepseek-flash", code: null, name: "DeepSeek Flash", chats: 2, questions: 4, average_usd: 0.02, cost_usd: 0.08 }], total: 8 } }))
    const { container } = await mountPage()

    expect(getAssistantSpending).toHaveBeenCalledWith({ range: "todo", group: "modelo", page: 1 })
    expect(screen.getByRole("heading", { name: "Detalle por modelo" })).toBeTruthy()
    expect(container.textContent).toContain("7 más en el detalle")
    expect(container.querySelector("tbody a, ol a")).toBeNull()
  })

  it("ordena el detalle desde el encabezado sin cambiar quién gasta más", async () => {
    await mountPage()
    fireEvent.click(screen.getByRole("button", { name: "Preguntas" }))
    await flush()
    expect(vi.mocked(getAssistantSpending).mock.calls).toEqual([[{ range: "30", group: "carrera", page: 1 }], [{ range: "30", group: "carrera", sort: "questions", dir: "asc", page: 1 }]])
  })

  it("si algo no carga lo dice y deja intentarlo otra vez", async () => {
    vi.mocked(getAssistantSpendingSummary).mockRejectedValueOnce(new Error("sin red"))
    const { container } = await mountPage()
    expect(container.textContent).toContain("No se pudo cargar el gasto del asistente")
    fireEvent.click(screen.getByRole("button", { name: /intentar|reintentar/i }))
    await flush()
    expect(tiles(container)).toHaveLength(4)
  })
})

describe("cómo se escribe el dinero y se pinta cada uso", () => {
  it("va siempre en dólares, con cuatro decimales si es poco, y nunca dice cero si algo costó", () => {
    expect([0, 0.00004, 0.0004, 0.01, 0.0186, 0.123, 0.9996, 1, 1234.5].map(formatSpent)).toEqual(["0,00 USD", "menos de 0,0001 USD", "0,0004 USD", "0,01 USD", "0,0186 USD", "0,12 USD", "1,00 USD", "1,00 USD", "1.234,50 USD"])
    expect([decimalsFor([null, 0, 0.5, 3]), decimalsFor([1.12, 0.0159])]).toEqual([2, 4])
  })

  it("cada uso conserva su color y su lugar aunque falten otros, y uno nuevo va al final", () => {
    expect(inChartOrder([{ use: "nuevo" }, { use: "busqueda" }, { use: "chat" }]).map(({ use }) => use)).toEqual(["chat", "busqueda", "nuevo"])
    expect(["chat", "documento", "lectura", "busqueda", "nuevo"].map(colorOf)).toEqual([1, 2, 3, 4, 5].map((slot) => `var(--chart-${slot})`))
  })
})
