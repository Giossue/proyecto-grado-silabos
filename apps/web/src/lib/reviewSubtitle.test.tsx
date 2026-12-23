import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"
import type { SyllabusEvent } from "@/api/reviews"
import { stateAndHistoryLines } from "@/lib/reviewSubtitle"

afterEach(cleanup)

/** Lo que se lee en cada línea, con el chip del estado como una palabra más. */
const read = (lines: ReactNode[]): string[] => {
  const page = render(
    <div>
      {lines.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
    </div>,
  )
  const texts = [...page.container.querySelectorAll("p")].map((item) => item.textContent ?? "")
  cleanup()
  return texts
}

describe("stateAndHistoryLines", () => {
  const events: SyllabusEvent[] = [
    { kind: "docente_firmo", at: "2026-12-22T14:00:00Z", revision_number: 2 },
    { kind: "biblioteca_verifico", at: "2026-12-22T13:00:00Z", revision_number: 2 },
    { kind: "aprobado", at: "2026-12-21T16:00:00Z", revision_number: 2 },
    { kind: "enviado", at: "2026-12-21T15:43:00Z", revision_number: 2 },
    { kind: "correccion", at: "2026-12-20T15:00:00Z", revision_number: 1 },
    { kind: "enviado", at: "2026-12-19T15:00:00Z", revision_number: 1 },
  ]

  it("pone el estado en una línea y el historial debajo", () => {
    expect(read(stateAndHistoryLines({ status: "aprobado", events }))).toEqual(["Estado:Aprobado", "Historial:6 movimientos"])
    expect(read(stateAndHistoryLines({ status: "en_coordinacion", events: events.slice(-1) }))).toEqual(["Estado:En coordinación", "Historial:1 movimiento"])
  })

  it("el historial dice quién hizo cada cosa y cuándo, del primer envío a lo último", async () => {
    render(<div>{stateAndHistoryLines({ status: "aprobado", events })}</div>)
    fireEvent.pointerMove(screen.getByRole("button", { name: "6 movimientos" }))
    await waitFor(() => expect(document.querySelector('[data-slot="tooltip-content"]')).toBeTruthy())
    const steps = [...document.querySelector('[data-slot="tooltip-content"] > ol')!.children].map((step) => [...step.children].map((part) => part.textContent!.replace(/\s/g, " ")))

    expect(steps).toEqual([
      ["El docente envió el sílabo", "19 dic 2026, 10:00 a. m."],
      ["Coordinación solicitó correcciones", "20 dic 2026, 10:00 a. m."],
      ["El docente volvió a enviar el sílabo", "21 dic 2026, 10:43 a. m."],
      ["Coordinación aprobó el sílabo", "21 dic 2026, 11:00 a. m."],
      ["Biblioteca firmó la bibliografía", "22 dic 2026, 8:00 a. m."],
      ["El docente firmó y finalizó", "22 dic 2026, 9:00 a. m."],
    ])
  })

  it("el estado va como chip, con su «i» que explica dónde está el sílabo", () => {
    render(<div>{stateAndHistoryLines({ status: "en_biblioteca" })}</div>)

    expect(screen.getByRole("button", { name: "En biblioteca" })).toBeInTheDocument()
  })

  it("junto al estado dice si el proceso limita lo que se puede hacer", () => {
    expect(read(stateAndHistoryLines({ status: "en_coordinacion", availability: "en_pausa" }))).toEqual(["Estado:En coordinación· En pausa"])
    expect(read(stateAndHistoryLines({ status: "borrador", availability: "cerrado" }))).toEqual(["Estado:Borrador· Proceso cerrado"])
    expect(read(stateAndHistoryLines({ status: "borrador", availability: "plazo_vencido" }))).toEqual(["Estado:Borrador· Plazo vencido"])
    expect(read(stateAndHistoryLines({ status: "borrador", availability: "disponible" }))).toEqual(["Estado:Borrador"])
  })

  it("omite lo que no hay y deja las notas al final de la primera línea", () => {
    expect(read(stateAndHistoryLines({ status: "borrador" }))).toEqual(["Estado:Borrador"])
    expect(stateAndHistoryLines({ status: null })).toEqual([])
    expect(read(stateAndHistoryLines({ status: "en_coordinacion", notes: ["Corrección solicitada por biblioteca"] }))).toEqual([
      "Estado:En coordinación· Corrección solicitada por biblioteca",
    ])
  })

  it("sin estado que mostrar deja solo la nota de la pantalla", () => {
    expect(read(stateAndHistoryLines({ status: null, notes: ["Hay un envío más reciente · solo consulta"] }))).toEqual([
      "Hay un envío más reciente · solo consulta",
    ])
  })
})
