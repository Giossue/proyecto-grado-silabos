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

  it("da la bienvenida con los nombres de la persona, la fecha de la institución y qué es el sistema", () => {
    const { container } = renderWithProviders(<HomePage />)
    const welcome = container.querySelector('section[aria-label="Bienvenida"]')!

    expect(container.querySelector("h1")!.textContent).toBe("Inicio")
    expect(container.querySelector("header")!.className).toContain("sr-only")
    expect(welcome.querySelector("h2")!.textContent).toBe("Le damos la bienvenida, María José")
    expect(welcome.textContent).toContain("jueves, 24 de diciembre de 2026")
    expect(welcome.textContent).toContain("nuevo sistema de sílabos de la Universidad Estatal de Bolívar")
  })

  it("con una cuenta de una sola palabra usa esa palabra", () => {
    signedAs("Administrador")
    const { container } = renderWithProviders(<HomePage />)
    expect(container.querySelector("h2")!.textContent).toBe("Le damos la bienvenida, Administrador")
  })
})
