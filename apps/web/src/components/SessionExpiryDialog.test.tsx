import { act, fireEvent, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getSession, logout, type Session } from "@/api/session"
import { SessionExpiryDialog } from "@/components/SessionExpiryDialog"
import { clearIntendedRoute, consumeIntendedRoute } from "@/lib/intended-route"
import { registerPendingWork } from "@/lib/pendingWork"
import { unattended } from "@/lib/sessionActivity"
import { sessionState } from "@/state/session"
import { navigation } from "@/test/nextNavigation"
import { renderWithProviders } from "@/test/render"

vi.mock("next/navigation", async () => import("@/test/nextNavigation"))
vi.mock("@/api/session", () => ({ getSession: vi.fn(), logout: vi.fn() }))

const MINUTE = 60_000
let entries = 0
let id = ""
let leavePage = (): void => undefined
const session = (minutes?: number) =>
  ({ user: { id: "u1", name: "Docente", email: "", email_verified: true, can_edit_identity: false }, active_role: null, available_roles: [], session_id: id, session_minutes: minutes }) as Session
const pass = (ms: number): Promise<void> => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const warning = (): HTMLElement | null => screen.queryByRole("dialog", { name: "Su sesión está por cerrarse" })

describe("SessionExpiryDialog", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    id = `s${(entries += 1)}`
    vi.mocked(logout).mockReset().mockResolvedValue(undefined)
    vi.mocked(getSession).mockReset().mockResolvedValue(session(120))
    window.localStorage.clear()
    clearIntendedRoute()
    navigation.reset("/docente/mis-silabos")
    window.history.replaceState(null, "", "/docente/mis-silabos")
    sessionState.replace(session(120))
    leavePage = renderWithProviders(<SessionExpiryDialog />).unmount
  })
  afterEach(() => {
    act(() => sessionState.clear())
    vi.useRealTimers()
  })

  it("avisa cinco minutos antes, con la cuenta atrás", async () => {
    await pass(114 * MINUTE)
    expect(warning()).toBeNull()
    await pass(MINUTE)
    expect(warning()!.textContent).toContain("5:00")
    await pass(30_000)
    expect(warning()!.textContent).toContain("4:30")
  })

  it("quien usa el sistema no recibe el aviso, tampoco si trabaja en otra pestaña", async () => {
    await pass(100 * MINUTE)
    fireEvent.keyDown(window, { key: "a" })
    await pass(100 * MINUTE)
    expect(warning()).toBeNull()
    window.localStorage.setItem("silabos:ultima-actividad", JSON.stringify({ session: id, at: Date.now() }))
    await pass(100 * MINUTE)
    expect(warning()).toBeNull()
  })

  it("«Extender sesión» la renueva en el servidor y vuelve a contar desde cero", async () => {
    await pass(116 * MINUTE)
    fireEvent.pointerMove(window)
    expect(warning()).not.toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Extender sesión" }))
    await pass(0)
    expect(getSession).toHaveBeenCalledTimes(1)
    expect(warning()).toBeNull()
    await pass(110 * MINUTE)
    expect(warning()).toBeNull()
    expect(logout).not.toHaveBeenCalled()
  })

  it("actualizar la página no reinicia el tiempo: el aviso sigue con la misma cuenta", async () => {
    await pass(116 * MINUTE)
    leavePage()
    await pass(MINUTE)
    renderWithProviders(<SessionExpiryDialog />)
    await pass(0)
    expect(warning()!.textContent).toContain("3:00")
  })

  it("si el tiempo se acabó con la página cerrada, al abrirla se cierra la sesión", async () => {
    await pass(116 * MINUTE)
    leavePage()
    await pass(10 * MINUTE)
    renderWithProviders(<SessionExpiryDialog />)
    await pass(0)
    expect(logout).toHaveBeenCalledTimes(1)
    expect(navigation.fullPath).toBe("/ingresar?error=sesion_inactiva")
  })

  it("un ingreso nuevo empieza de cero aunque quede la hora del anterior", async () => {
    await pass(116 * MINUTE)
    act(() => sessionState.replace({ ...session(120), session_id: `${id}-nuevo` }))
    await pass(MINUTE)
    expect(warning()).toBeNull()
  })

  it("mientras avisa solo valen sus dos botones", async () => {
    await pass(116 * MINUTE)
    fireEvent.keyDown(warning()!, { key: "Escape" })
    expect(warning()).not.toBeNull()
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual(["Extender sesión", "Cerrar sesión"])
  })

  it("sin nadie frente al equipo, lo que se pide solo no alarga la sesión; extenderla sí", async () => {
    expect(unattended()).toBe(false)
    await pass(2 * MINUTE)
    expect(unattended()).toBe(true)
    await pass(114 * MINUTE)
    let attended: boolean | null = null
    vi.mocked(getSession).mockImplementation(async () => ((attended = !unattended()), session(120)))
    fireEvent.click(screen.getByRole("button", { name: "Extender sesión" }))
    await pass(0)
    expect(attended).toBe(true)
  })

  it("si no se pudo extender, lo dice y sigue la cuenta", async () => {
    vi.mocked(getSession).mockRejectedValue(new Error("sin red"))
    await pass(116 * MINUTE)
    fireEvent.click(screen.getByRole("button", { name: "Extender sesión" }))
    await pass(0)
    expect(warning()!.textContent).toContain("No se pudo extender la sesión")
  })

  it("sin respuesta guarda lo pendiente, cierra la sesión y recuerda dónde estaba", async () => {
    const steps: string[] = []
    const release = registerPendingWork(async () => (steps.push("guardar"), true))
    vi.mocked(logout).mockImplementation(async () => void steps.push("cerrar") as never)
    await pass(121 * MINUTE)
    release()
    expect(steps).toEqual(["guardar", "cerrar"])
    expect(sessionState.current.value).toBeNull()
    expect(navigation.fullPath).toBe("/ingresar?error=sesion_inactiva")
    expect(consumeIntendedRoute()).toBe("/docente/mis-silabos")
  })

  it("«Cerrar sesión» la cierra enseguida, sin decir que fue por inactividad", async () => {
    await pass(116 * MINUTE)
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }))
    await pass(0)
    expect(logout).toHaveBeenCalledTimes(1)
    expect(navigation.fullPath).toBe("/ingresar")
    expect(consumeIntendedRoute()).toBeNull()
  })
})
