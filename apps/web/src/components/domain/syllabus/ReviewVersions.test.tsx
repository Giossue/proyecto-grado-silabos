import { cleanup, fireEvent, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ReviewDetail } from "@/api/reviews"
import { ReviewVersions } from "@/components/domain/syllabus/ReviewVersions"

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

const mount = (data: ReviewDetail, onSelect = vi.fn()) => ({ view: render(<ReviewVersions data={data} selectedId={data.revision.id} onSelect={onSelect} />), onSelect })
const withTimeline = (timeline: unknown[]): ReviewDetail => ({ ...detail("r2", 2), timeline }) as ReviewDetail

describe("ReviewVersions", () => {
  afterEach(() => cleanup())

  it("agrupa las versiones por día, marca la actual y muestra sus eventos y comentarios", () => {
    const { view } = mount(detail("r2", 2))

    expect(view.container.textContent).toContain("Versión 2 · Corregida tras observaciones")
    expect(view.container.textContent).toContain("Versión actual")
    expect(view.container.textContent).toContain("Versión 1 · Primer envío")
    expect(view.container.textContent).toContain("Coordinación solicitó correcciones")
    expect(view.container.textContent).toContain("Revise la unidad 2.")
    expect(view.container.querySelectorAll("h3")).toHaveLength(2)
  })

  it("muestra que Coordinación aprobó primero y que después Biblioteca firmó la bibliografía", () => {
    const { view } = mount(
      withTimeline([
        { kind: "biblioteca_verifico", at: "2026-10-31T15:00:00Z", revision_id: "r2", revision_number: 2, by: "Bibliotecaria Demo", comment: null, previous_id: null },
        { kind: "aprobado", at: "2026-10-31T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Coordinadora Demo", comment: null, previous_id: null },
        { kind: "enviado", at: "2026-10-30T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: "r1" },
      ]),
    )

    expect(view.container.textContent).toContain("Biblioteca firmó la bibliografía")
    expect(view.container.textContent).toContain("Coordinación aprobó el sílabo")
    expect(view.container.textContent).toContain("Versión 2 · Aprobada")
  })

  it("una versión que Coordinación aprobó y Biblioteca devolvió no se marca como aprobada", () => {
    const { view } = mount(
      withTimeline([
        { kind: "devuelto_biblioteca", at: "2026-10-31T15:00:00Z", revision_id: "r2", revision_number: 2, by: null, comment: "Básica, libro 1: el ISBN es incorrecto.", previous_id: null },
        { kind: "aprobado", at: "2026-10-31T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Coordinadora Demo", comment: null, previous_id: null },
        { kind: "enviado", at: "2026-10-30T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: "r1" },
      ]),
    )

    expect(view.container.textContent).toContain("Biblioteca solicitó correcciones")
    expect(view.container.textContent).toContain("Versión 2 · Corregida tras observaciones")
    expect(view.container.textContent).not.toContain("Aprobada")
  })

  it("muestra la firma final del docente después de la aprobación, con su hora", () => {
    const { view } = mount(
      withTimeline([
        { kind: "docente_firmo", at: "2026-11-01T09:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: null },
        { kind: "aprobado", at: "2026-10-31T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Coordinadora Demo", comment: null, previous_id: null },
        { kind: "enviado", at: "2026-10-30T10:00:00Z", revision_id: "r2", revision_number: 2, by: "Docente Demo", comment: null, previous_id: "r1" },
      ]),
    )

    const items = [...view.container.querySelectorAll("ul li")].map((item) => item.textContent ?? "")
    const approved = items.findIndex((text) => text.includes("Coordinación aprobó el sílabo"))
    const signed = items.findIndex((text) => text.includes("El docente firmó y finalizó"))
    expect(approved).toBeGreaterThanOrEqual(0)
    expect(signed).toBeGreaterThan(approved)
    expect(items[signed]).toMatch(/\d{2}:\d{2}/)
  })

  it("al pulsar una versión avisa cuál se eligió", () => {
    const { view, onSelect } = mount(detail("r2", 2))

    fireEvent.click([...view.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Versión 1 · Primer envío"))!)

    expect(onSelect).toHaveBeenCalledWith("r1")
  })
})
