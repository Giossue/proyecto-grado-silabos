import { cleanup, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { getReview, getReviewPdf, type ReviewDetail } from "@/api/reviews"
import CoordinationReviewHistoryPage from "./CoordinationReviewHistoryPage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import { sidebarHidden } from "@/state/sidebarHidden"

const route = vi.hoisted(() => ({ params: { revision: "r2" } as Record<string, string> }))

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => route.params }))
vi.mock("@/api/reviews", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/reviews")>()), getReview: vi.fn(), getReviewPdf: vi.fn() }))

const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const detail = (revision: string, number: number): ReviewDetail => ({
  syllabus: { id: "s1", subject: "Calidad de Software", code: "SW-603", period: "2026-2027", state: "en_revision", stage: "coordinacion", teachers: ["Docente Demo"] },
  presentation: { appearance: {}, title: "SÍLABO", logos: { institution: "/a.png", faculty: "/b.png" } },
  revision: { id: revision, number, submitted_at: "2026-10-30T10:00:00Z", submitted_by: "Docente Demo", is_current: number === 2, snapshot: { sections: [{ key: "descripcion", title: "Descripción", fields: [{ key: "objetivo", label: "Objetivo general", quien_llena: "docente", value: doc("Contenido") }] }] } },
  history: [
    { id: "r1", number: 1, submitted_at: "2026-10-29T10:00:00Z", submitted_by: "Docente Demo", approved_at: null },
    { id: "r2", number: 2, submitted_at: "2026-10-30T10:00:00Z", submitted_by: "Docente Demo", approved_at: null },
  ],
  timeline: [
    { kind: "enviado", at: "2026-10-30T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: "r1" },
    { kind: "correccion", at: "2026-10-29T15:00:00Z", revision_id: "r1", revision_number: 1, by: "Coordinadora Demo", comment: "Revise la unidad 2.", previous_id: null },
    { kind: "enviado", at: "2026-10-29T10:00:00Z", revision_id: "r1", revision_number: 1, by: "Docente Demo", comment: null, previous_id: null },
  ],
  correction_request: null,
  decisions_allowed: true,
  reset: { allowed: false },
}) as unknown as ReviewDetail

const mountPage = async () => {
  const view = renderWithProviders(<CoordinationReviewHistoryPage />)
  await flush()
  return view
}
const panel = (): HTMLElement => document.querySelector<HTMLElement>('aside[aria-label="Historial de versiones"]')!

describe("CoordinationReviewHistoryPage", () => {
  beforeEach(() => {
    navigation.reset("/coordinacion/revisiones/r2/historial")
    vi.mocked(getReview).mockReset().mockResolvedValue(detail("r2", 2))
    vi.mocked(getReviewPdf).mockReset().mockRejectedValue(new ApiError("No se pudo preparar la vista previa", 503))
    URL.createObjectURL = vi.fn(() => "blob:pdf")
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => {
    cleanup()
    document.body.innerHTML = ""
  })

  it("muestra el documento de la versión elegida y el panel de versiones agrupado por día, con la actual marcada", async () => {
    const { container } = await mountPage()

    expect(panel().textContent).toContain("Versión 2 · Corregida tras observaciones")
    expect(panel().textContent).toContain("Versión actual")
    expect(panel().textContent).toContain("Versión 1 · Primer envío")
    expect(panel().textContent).toContain("Coordinación pidió correcciones")
    expect(panel().textContent).toContain("Revise la unidad 2.")
    expect(panel().querySelectorAll("h3")).toHaveLength(2)
    expect(container.textContent).toContain("Contenido")
    expect(container.textContent).toContain("Calidad de Software")
  })

  it("muestra que Coordinación aprobó primero y que después Biblioteca firmó la bibliografía", async () => {
    vi.mocked(getReview).mockResolvedValue({
      ...detail("r2", 2),
      timeline: [
        { kind: "biblioteca_verifico", at: "2026-10-31T15:00:00Z", revision_id: "r2", revision_number: 2, by: "Bibliotecaria Demo", comment: null, previous_id: null },
        { kind: "aprobado", at: "2026-10-31T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Coordinadora Demo", comment: null, previous_id: null },
        { kind: "enviado", at: "2026-10-30T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: "r1" },
      ],
    } as ReviewDetail)
    await mountPage()

    expect(panel().textContent).toContain("Biblioteca firmó la bibliografía")
    expect(panel().textContent).toContain("Coordinación aprobó el sílabo")
    expect(panel().textContent).toContain("Versión 2 · Aprobada")
  })

  it("una versión que Coordinación aprobó y Biblioteca devolvió no se marca como aprobada", async () => {
    vi.mocked(getReview).mockResolvedValue({
      ...detail("r2", 2),
      timeline: [
        { kind: "devuelto_biblioteca", at: "2026-10-31T15:00:00Z", revision_id: "r2", revision_number: 2, by: null, comment: "Básica, libro 1: el ISBN es incorrecto.", previous_id: null },
        { kind: "aprobado", at: "2026-10-31T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Coordinadora Demo", comment: null, previous_id: null },
        { kind: "enviado", at: "2026-10-30T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: "r1" },
      ],
    } as ReviewDetail)
    await mountPage()

    expect(panel().textContent).toContain("Biblioteca devolvió al docente")
    expect(panel().textContent).toContain("Versión 2 · Corregida tras observaciones")
    expect(panel().textContent).not.toContain("Aprobada")
  })

  it("muestra la firma final del docente después de la aprobación, con su hora", async () => {
    vi.mocked(getReview).mockResolvedValue({
      ...detail("r2", 2),
      timeline: [
        { kind: "docente_firmo", at: "2026-11-01T09:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: null },
        { kind: "aprobado", at: "2026-10-31T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Coordinadora Demo", comment: null, previous_id: null },
        { kind: "enviado", at: "2026-10-30T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: "r1" },
      ],
    } as ReviewDetail)
    await mountPage()

    const items = [...panel().querySelectorAll("ul li")].map((item) => item.textContent ?? "")
    const approved = items.findIndex((text) => text.includes("Coordinación aprobó el sílabo"))
    const signed = items.findIndex((text) => text.includes("Docente firmó y finalizó"))
    expect(approved).toBeGreaterThanOrEqual(0)
    expect(signed).toBeGreaterThan(approved)
    expect(items[signed]).toMatch(/\d{2}:\d{2}/)
  })

  it("usa la cabecera de siempre: sin menú lateral, con «Volver a la revisión» y el título de la versión", async () => {
    const view = await mountPage()

    expect(sidebarHidden.value).toBe(1)
    expect(document.querySelector('header[aria-label="Herramientas del historial"]')).toBeNull()
    expect(document.querySelector("h1")?.textContent).toBe("Calidad de Software")
    fireEvent.click([...document.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Volver a la revisión")!)
    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/revisiones/r2")
    view.unmount()
    expect(sidebarHidden.value).toBe(0)
  })

  it("al elegir otra versión abre ese envío", async () => {
    await mountPage()

    fireEvent.click([...panel().querySelectorAll("button")].find((button) => button.textContent?.includes("Versión 1 · Primer envío"))!)

    expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revisiones/r1/historial")
  })

  it("muestra el PDF de la versión elegida dentro de la página", async () => {
    vi.mocked(getReviewPdf).mockResolvedValue(new Blob(["%PDF"], { type: "application/pdf" }))
    const { container } = await mountPage()

    expect(getReviewPdf).toHaveBeenCalledWith("r2")
    expect(container.querySelector("[data-history-document] iframe")?.getAttribute("src")).toBe("blob:pdf#toolbar=0&navpanes=0&view=FitH")
    expect(container.textContent).not.toContain("Contenido")
  })

  it("si el PDF no se puede preparar, lo avisa y muestra la versión armada", async () => {
    const { container } = await mountPage()

    expect(container.textContent).toContain("No se pudo mostrar el documento")
    expect(container.textContent).toContain("Contenido")
  })

  it("no tiene «Resaltar cambios»", async () => {
    await mountPage()

    expect(document.querySelector('button[aria-label="Resaltar cambios"]')).toBeNull()
  })
})
