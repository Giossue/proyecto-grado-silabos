import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Session } from "@/api/session"
import { sessionState } from "@/state/session"
import { renderWithProviders } from "@/test/render"
import HomePage from "./HomePage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))

const signedAs = (name: string): void =>
  sessionState.replace({ user: { id: "u", name, email: "p@example.test", email_verified: true, can_edit_identity: false }, active_role: null, available_roles: [], institution: { today: "2026-12-24", timezone: "America/Guayaquil" } } as unknown as Session)

describe("Inicio", () => {
  beforeEach(() => signedAs("María José Pérez López"))

  it("da la bienvenida con el nombre completo de la persona, la fecha de la institución y qué es el sistema", () => {
    const { container } = renderWithProviders(<HomePage />)
    const welcome = container.querySelector('section[aria-label="Bienvenida"]')!

    expect(container.querySelector("h1")!.textContent).toBe("Inicio")
    expect(container.querySelector("header")!.className).toContain("sr-only")
    expect(welcome.querySelector("h2")!.textContent).toBe("Bienvenido, María José Pérez López")
    expect(welcome.textContent).toContain("jueves, 24 de diciembre de 2026")
    expect(welcome.textContent).toContain("nuevo sistema de sílabos de la Universidad Estatal de Bolívar")
  })

  it("con una cuenta de una sola palabra usa esa palabra", () => {
    signedAs("Administrador")
    const { container } = renderWithProviders(<HomePage />)
    expect(container.querySelector("h2")!.textContent).toBe("Bienvenido, Administrador")
  })

  it("los tutoriales son tarjetas, sin pestañas, y cada una se abre en una ventana que empieza sola", async () => {
    renderWithProviders(<HomePage />)
    expect(screen.queryByRole("tab")).toBeNull()

    const card = screen.getByRole("button", { name: /Recorrido del sílabo/ })
    expect(card.textContent).toContain("¿Qué pasos sigue un sílabo hasta su aprobación?")
    card.focus()
    fireEvent.click(card)
    expect(await screen.findByRole("dialog", { name: "Recorrido del sílabo" })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole("dialog"))
    expect(await screen.findByRole("button", { name: "Pausar" }, { timeout: 10000 })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(card))
  }, 15000)
})
