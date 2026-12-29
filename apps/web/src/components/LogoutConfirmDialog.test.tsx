import { act, fireEvent, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { logout } from "@/api/session"
import { LogoutConfirmDialog } from "@/components/LogoutConfirmDialog"
import { registerPendingWork } from "@/lib/pendingWork"
import { reviewDraft } from "@/lib/reviewDraft"
import { unsavedAnswers } from "@/lib/unsavedAnswers"
import { sessionState } from "@/state/session"
import { logoutConfirmOpen } from "@/state/shellDialogs"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", async () => import("@/test/nextNavigation"))
vi.mock("@/api/session", () => ({ getSession: vi.fn(), logout: vi.fn(async () => undefined) }))

const own = () => unsavedAnswers("user-1", "s1")
const confirm = async (): Promise<void> => {
  fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }))
  await flush()
}

describe("LogoutConfirmDialog", () => {
  beforeEach(async () => {
    vi.mocked(logout).mockClear()
    window.localStorage.clear()
    sessionState.replace({ user: { id: "user-1", name: "Docente", email: "", email_verified: true, can_edit_identity: false }, active_role: null, available_roles: [] })
    renderWithProviders(<LogoutConfirmDialog />)
    act(() => {
      logoutConfirmOpen.value = true
    })
    await flush()
  })
  afterEach(() => {
    act(() => {
      logoutConfirmOpen.value = false
    })
    window.localStorage.clear()
  })

  it("guarda lo pendiente antes de cerrar", async () => {
    const steps: string[] = []
    vi.mocked(logout).mockImplementationOnce(async () => void steps.push("cerrar") as never)
    const release = registerPendingWork(async () => (steps.push("guardar"), true))
    await confirm()
    release()
    expect(steps).toEqual(["guardar", "cerrar"])
    expect(sessionState.current.value).toBeNull()
  })

  it("si algo no se pudo guardar avisa y espera una segunda confirmación, y entonces lo borra del equipo", async () => {
    own().keep("objetivo", { label: "Objetivo", answer: "Texto", base: "null", sent: 0 })
    await confirm()
    expect(logout).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog").textContent).toContain("Si cierra sesión en este equipo, las perderá")
    await confirm()
    expect(logout).toHaveBeenCalledTimes(1)
    expect(own().all()).toEqual({})
  })

  it("con comentarios de una revisión sin enviar avisa igual, y al confirmar los borra", async () => {
    reviewDraft("user-1", "r1").comment("objetivo", "Precise")
    await confirm()
    expect(logout).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog").textContent).toContain("Hay comentarios de una revisión sin enviar. Si cierra sesión en este equipo, los perderá")
    await confirm()
    expect(logout).toHaveBeenCalledTimes(1)
    expect(window.localStorage.length).toBe(0)
  })

  it("si hay de las dos cosas, nombra las dos", async () => {
    own().keep("objetivo", { label: "Objetivo", answer: "Texto", base: "null", sent: 0 })
    reviewDraft("user-1", "r1").writeNote("Revise todo")
    await confirm()
    expect(screen.getByRole("dialog").textContent).toContain("Hay respuestas de un sílabo que no se pudieron guardar y comentarios de una revisión sin enviar. Si cierra sesión en este equipo, los perderá")
  })
})
