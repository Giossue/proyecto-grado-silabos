import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SettingsLayout } from "@/layouts/settings/Layout"
import { paths } from "@/lib/routes"
import { sessionState } from "@/state/session"
import { settingsReturn, trackSettingsReturn } from "@/state/settingsReturn"
import { navigation } from "@/test/nextNavigation"
import { renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))

const coordinatorSession = {
  user: { id: "u1", name: "Ana", email: "ana@ueb.edu.ec", email_verified: true, can_edit_identity: false },
  active_role: { id: "r1", code: "coordinador" as const, career_id: "c1", career_name: "Software" },
  available_roles: [],
}

let previous: string | null = null
const visit = (href: string): void => {
  act(() => navigation.push(href))
  trackSettingsReturn(href, previous)
  previous = href
}

describe("Configuración: Volver", () => {
  beforeEach(() => {
    previous = null
    settingsReturn.value = null
    navigation.reset("/")
    sessionState.replace(coordinatorSession)
  })
  afterEach(() => sessionState.clear())

  it("lleva a donde estaba antes de entrar, aunque se haya vuelto a abrir Configuración", async () => {
    visit("/coordinacion/proyecto-carrera/banco-de-opciones")
    visit(paths.coordination.settings)
    const user = userEvent.setup()
    renderWithProviders(<SettingsLayout><p>Contenido</p></SettingsLayout>)

    await user.click(screen.getByRole("button", { name: "Volver" }))

    expect(navigation.fullPath).toBe("/coordinacion/proyecto-carrera/banco-de-opciones")
  })

  it("si se abrió Configuración directo, lleva al inicio del rol", async () => {
    visit(paths.coordination.settings)
    const user = userEvent.setup()
    renderWithProviders(<SettingsLayout><p>Contenido</p></SettingsLayout>)

    await user.click(screen.getByRole("button", { name: "Volver" }))

    expect(navigation.fullPath).toBe(paths.coordination.reviews)
  })

  it("es una sola pantalla: título, subtítulo y sus secciones, sin pestañas", () => {
    visit(paths.coordination.settings)
    renderWithProviders(<SettingsLayout><p>Contenido</p></SettingsLayout>)

    expect(screen.getByRole("heading", { name: "Configuración" })).toBeTruthy()
    expect(screen.getByText("Administre su cuenta, su seguridad y sus avisos")).toBeTruthy()
    expect(screen.getByText("Contenido")).toBeTruthy()
    expect(screen.queryByRole("tablist")).toBeNull()
  })

  it("usa el ancho de las demás pantallas y reparte las tarjetas en columnas cuando hay espacio", () => {
    visit(paths.coordination.settings)
    const { container } = renderWithProviders(<SettingsLayout><p>Contenido</p></SettingsLayout>)

    const grid = container.querySelector("[data-settings-grid]")!
    expect(grid.className).toContain("@5xl:grid-cols-3")
    expect(grid.closest(".max-w-6xl")).not.toBeNull()
  })
})

