import { cleanup, render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { stateAndSentLines } from "@/lib/reviewSubtitle"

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

describe("stateAndSentLines", () => {
  it("pone el estado en una línea y cuándo se envió debajo", () => {
    const lines = stateAndSentLines({ status: "en_biblioteca", sentAt: "2026-09-16T15:05:00Z" })
    expect(lines).toHaveLength(2)
    expect(read(lines)[0]).toBe("Estado:En biblioteca")
    expect(read(lines)[1]).toMatch(/^Enviado el .*2026.*:/)
  })

  it("el estado va como chip, con su «i» que explica dónde está el sílabo", () => {
    render(<div>{stateAndSentLines({ status: "en_biblioteca" })}</div>)

    expect(screen.getByRole("button", { name: "En biblioteca" })).toBeInTheDocument()
  })

  it("junto al estado dice si el proceso limita lo que se puede hacer", () => {
    expect(read(stateAndSentLines({ status: "en_coordinacion", availability: "en_pausa" }))).toEqual(["Estado:En coordinación· En pausa"])
    expect(read(stateAndSentLines({ status: "borrador", availability: "cerrado" }))).toEqual(["Estado:Borrador· Proceso cerrado"])
    expect(read(stateAndSentLines({ status: "borrador", availability: "plazo_vencido" }))).toEqual(["Estado:Borrador· Plazo vencido"])
    expect(read(stateAndSentLines({ status: "borrador", availability: "disponible" }))).toEqual(["Estado:Borrador"])
  })

  it("avisa a quien le toca actuar", () => {
    expect(read(stateAndSentLines({ status: "en_coordinacion", pendingForMe: true }))).toEqual(["Estado:En coordinación· Pendiente de usted"])
    expect(read(stateAndSentLines({ status: "en_coordinacion", pendingForMe: false }))).toEqual(["Estado:En coordinación"])
  })

  it("omite lo que no hay y deja las notas al final de la primera línea", () => {
    expect(read(stateAndSentLines({ status: "borrador" }))).toEqual(["Estado:Borrador"])
    expect(stateAndSentLines({ status: null })).toEqual([])
    expect(read(stateAndSentLines({ status: "en_coordinacion", notes: ["Corrección solicitada por biblioteca"] }))).toEqual([
      "Estado:En coordinación· Corrección solicitada por biblioteca",
    ])
  })

  it("sin estado que mostrar deja solo la nota de la pantalla", () => {
    expect(read(stateAndSentLines({ status: null, notes: ["Hay un envío más reciente · solo consulta"] }))).toEqual([
      "Hay un envío más reciente · solo consulta",
    ])
  })
})
