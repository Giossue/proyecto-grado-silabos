import { fireEvent, screen, within } from "@testing-library/react"
import { cardTitleClass, highlightCardClass } from "@/lib/rowActivation"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { DashboardDeadline } from "@/api/dashboard"
import { getDashboard } from "@/api/dashboard"
import { getKeptVersion, getTeacherSyllabi, type SyllabiResponse } from "@/api/syllabi"
import { getTeacherSupportDocuments } from "@/api/support-documents"
import type { Signal } from "@/lib/signal"
import { deadlineState } from "@/state/deadline"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import { SYLLABUS_PREVIEW_KEY } from "@/components/domain/syllabus/syllabusPreview"
import TeacherSyllabiPage from "./TeacherSyllabiPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/state/deadline", async () => {
  const { signal } = await import("@/lib/signal")
  return { deadlineState: { deadline: signal(null) } }
})
vi.mock("@/api/dashboard", () => ({ getDashboard: vi.fn() }))
vi.mock("@/api/syllabi", () => ({ getTeacherSyllabi: vi.fn(), getKeptVersion: vi.fn() }))
vi.mock("@/api/support-documents", () => ({ getTeacherSupportDocuments: vi.fn(), viewSupportDocument: vi.fn() }))

const deadline = deadlineState.deadline as Signal<DashboardDeadline | null>

const syllabi: SyllabiResponse = {
  filters: { q: null, state: null },
  syllabi: {
    data: [{ id: "s1", subject: "Álgebra Lineal", code: "MAT-101", convocation: "c1", period: "2026-2027", state: "sin_iniciar", estado_visible: "sin_iniciar", iniciado_en: null, parallels: ["A"], guardado_en: "2026-10-27T15:46:00Z" }],
    current_page: 1, last_page: 1, per_page: 15, total: 1, from: 1, to: 1,
  },
}

const mountPage = async () => {
  const view = renderWithProviders(<TeacherSyllabiPage />)
  await flush()
  return view
}

const list = (container: HTMLElement): HTMLElement => container.querySelector<HTMLElement>('[aria-label="Mis sílabos"]')!

describe("TeacherSyllabiPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    navigation.reset("/docente/mis-silabos")
    sessionStorage.clear()
    deadline.value = null
    vi.mocked(getTeacherSyllabi).mockResolvedValue(syllabi)
  })

  it("deja «Documentos de apoyo» para el sílabo y el historial para el menú lateral", async () => {
    vi.mocked(getTeacherSupportDocuments).mockResolvedValue({ data: [{ id: "d1", title: "Proyecto de carrera", size: 2048, uploaded_at: "2026-11-02T15:00:00Z" }] })
    const { container } = await mountPage()

    expect(container.querySelector('[aria-label="Documentos de apoyo"]')).toBeNull()
    expect(container.querySelector('[aria-label="Historial"]')).toBeNull()
    expect(getTeacherSupportDocuments).not.toHaveBeenCalled()
  })

  it("muestra los sílabos sin indicadores arriba", async () => {
    const { container } = await mountPage()

    expect(getDashboard).not.toHaveBeenCalled()
    expect(container.textContent).not.toContain("Sílabos por entregar")
    expect(container.textContent).not.toContain("Continuar mis sílabos")
    expect(list(container).textContent).toContain("Álgebra Lineal")
  })

  it("al abrir un sílabo enviado avisa que cargue como documento", async () => {
    vi.mocked(getTeacherSyllabi).mockResolvedValue({ ...syllabi, syllabi: { ...syllabi.syllabi, data: [{ ...syllabi.syllabi.data[0]!, state: "en_revision" }] } })
    const { container } = await mountPage()

    fireEvent.click(container.querySelector('[aria-label="Abrir sílabo de Álgebra Lineal"]')!)
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos/s1")
    expect(sessionStorage.getItem(SYLLABUS_PREVIEW_KEY)).toBe("s1")
  })

  it("al abrir un sílabo sin enviar no deja el aviso de documento", async () => {
    sessionStorage.setItem(SYLLABUS_PREVIEW_KEY, "s1")
    const { container } = await mountPage()

    fireEvent.keyDown(container.querySelector('[aria-label="Abrir sílabo de Álgebra Lineal"]')!, { key: "Enter" })
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos/s1")
    expect(sessionStorage.getItem(SYLLABUS_PREVIEW_KEY)).toBeNull()
  })

  it("marca «Pendiente» lo que le falta hacer al docente, y solo mientras se puede", async () => {
    const item = syllabi.syllabi.data[0]!
    const statuses = [["sin_iniciar", "disponible"], ["borrador", "disponible"], ["correccion_biblioteca", "disponible"], ["en_coordinacion", "disponible"], ["aprobado", "disponible"], ["borrador", "cerrado"]] as const
    vi.mocked(getTeacherSyllabi).mockResolvedValue({ ...syllabi, syllabi: { ...syllabi.syllabi, data: statuses.map(([estado_visible, proceso_disponibilidad], index) => ({ ...item, id: `s${index}`, estado_visible, proceso_disponibilidad })) } })
    const { container } = await mountPage()

    expect([...list(container).children].map((card) => card.querySelector("[data-pending]") !== null)).toEqual([true, true, true, false, false, false])
  })

  it("la tarjeta no muestra el último guardado", async () => {
    const { container } = await mountPage()

    const card = list(container).textContent
    expect(card).not.toContain("Último guardado")
    expect(card).not.toContain("Sin guardados")
  })

  it("acomoda hasta cuatro tarjetas por fila", async () => {
    const { container } = await mountPage()

    expect(list(container)).toHaveClass("lg:grid-cols-3", "xl:grid-cols-4")
  })

  it("con una página que no existe vuelve a la última", async () => {
    navigation.reset("/docente/mis-silabos?page=99")
    vi.mocked(getTeacherSyllabi).mockImplementation(async ({ page = 1 } = {}) => ({
      ...syllabi,
      syllabi: { ...syllabi.syllabi, data: page > 2 ? [] : syllabi.syllabi.data, current_page: page, last_page: 2, total: 16 },
    }))
    const { container } = await mountPage()
    await flush()

    expect(vi.mocked(getTeacherSyllabi).mock.calls.map(([asked]) => asked?.page)).toEqual([99, 2])
    expect(list(container).textContent).toContain("Álgebra Lineal")
    expect(container.textContent).not.toContain("Ningún sílabo coincide")
  })

  it("muestra la paginación cuando hay más de una página", async () => {
    vi.mocked(getTeacherSyllabi).mockResolvedValue({ ...syllabi, syllabi: { ...syllabi.syllabi, last_page: 2, total: 30, from: 1, to: 15 } })
    const { container } = await mountPage()

    expect(container.textContent).toContain("1–15 de 30")
    expect(container.querySelector('[aria-label="Paginación de mis sílabos"]')).not.toBeNull()
  })

  it("sin sílabos solo lo dice, sin buscador ni filtros, con o sin proceso abierto", async () => {
    const empty = { ...syllabi.syllabi, data: [], total: 0, from: null, to: null }
    for (const convocation_open of [false, true]) {
      vi.mocked(getTeacherSyllabi).mockResolvedValue({ ...syllabi, syllabi: empty, convocation_open })
      const { container, unmount } = await mountPage()
      expect(container.textContent).toContain("No hay sílabos asignados")
      expect(container.querySelector("form")).toBeNull()
      expect(container.textContent).not.toContain("No hay un proceso de sílabos abierto")
      expect(container.textContent).not.toContain("Cuando Administración lo abra")
      unmount()
    }
  })

  it("al final lista los paralelos que ya no están a su cargo y deja consultar lo que escribió, también sin sílabos", async () => {
    const kept = { id: "v1", saved_at: "2026-12-20T14:00:00Z", reason: "cambio_docente" as const, subject: "Redes", parallel: "B", period: "2026-2027" }
    vi.mocked(getTeacherSyllabi).mockResolvedValue({ ...syllabi, syllabi: { ...syllabi.syllabi, data: [], total: 0, from: null, to: null }, kept_versions: [kept] })
    vi.mocked(getKeptVersion).mockResolvedValue({ version: { ...kept, sections: [{ title: "Datos generales", answers: [{ key: "tema", label: "Tema", document: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Enrutamiento" }] }] }, question: null, same: false }] }] } })
    const { container } = await mountPage()

    const section = container.querySelector<HTMLElement>("[data-kept-versions]")!
    expect(section.textContent).toContain("Paralelos que ya no están a su cargo")
    expect(section.textContent).toMatch(/Redes, paralelo B.*Al dejar el paralelo · 20 dic 2026/)
    fireEvent.click(within(section).getByRole("button"))
    await flush()
    expect(getKeptVersion).toHaveBeenCalledWith("v1")
    expect(screen.getByRole("dialog").textContent).toContain("Enrutamiento")
  })

  it("sin paralelos que haya dejado no sale ese apartado", async () => {
    const { container } = await mountPage()

    expect(container.querySelector("[data-kept-versions]")).toBeNull()
  })

  it("vuelve a pedir los sílabos al filtrar", async () => {
    const { container } = await mountPage()

    fireEvent.submit(container.querySelector("form")!)
    await flush()
    expect(getTeacherSyllabi).toHaveBeenCalledTimes(2)
  })

  it("toma la búsqueda, el estado y la página de la URL", async () => {
    navigation.reset("/docente/mis-silabos?q=algebra&state=borrador&page=2")
    await mountPage()

    expect(getTeacherSyllabi).toHaveBeenCalledWith({ q: "algebra", state: "borrador", page: 2 })
  })

  it("titula cada sílabo con un h2 bajo el h1 de la página, con el mismo estilo de tarjeta", async () => {
    const { container } = await mountPage()

    const title = within(list(container)).getByRole("heading", { name: "Álgebra Lineal" })
    expect(title.tagName).toBe("H2")
    expect(title).toHaveAttribute("data-slot", "card-title")
    expect(title.className).toBe(`${cardTitleClass} font-heading leading-snug font-medium`)
    expect(title.closest("[data-slot=card]")).toHaveClass(...highlightCardClass.split(" "))
    expect(title.closest("[data-slot=card]")!.querySelector("[data-card-arrow]")).not.toBeNull()
    expect(title.closest('[aria-label="Abrir sílabo de Álgebra Lineal"]')!.classList.contains("group/card")).toBe(true)
    expect(container.querySelector("h1")).not.toBeNull()
  })

  it("al seleccionar, solo las tarjetas aprobadas llevan casilla y pulsar la tarjeta la marca", async () => {
    const first = syllabi.syllabi.data[0]!
    vi.mocked(getTeacherSyllabi).mockResolvedValue({
      ...syllabi,
      approved: { total: 1, ids: ["s2"] },
      syllabi: { ...syllabi.syllabi, data: [first, { ...first, id: "s2", subject: "Redes", state: "aprobado", estado_visible: "aprobado" }] },
    })
    const { container } = await mountPage()
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0)

    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))
    expect(screen.getAllByRole("checkbox")).toHaveLength(1)
    fireEvent.click(within(list(container)).getByText("Redes"))
    expect(screen.getByRole("checkbox")).toBeChecked()
    fireEvent.click(screen.getByRole("checkbox"))
    expect(screen.getByRole("checkbox")).not.toBeChecked()
    fireEvent.click(within(list(container)).getByText("Álgebra Lineal"))
    expect(navigation.push).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    fireEvent.click(within(list(container)).getByText("Redes"))
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos/s2")
  })

  it("sin aprobados no ofrece seleccionar", async () => {
    await mountPage()
    expect(screen.queryByRole("button", { name: "Seleccionar" })).toBeNull()
  })
})
