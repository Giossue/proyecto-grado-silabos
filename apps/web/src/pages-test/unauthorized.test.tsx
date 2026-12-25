import { act, render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getSession, type Session } from "@/api/session"
import AppEvents from "@/components/AppEvents"
import { clearIntendedRoute, consumeIntendedRoute } from "@/lib/intended-route"
import { handleForbidden, handleRoleRequired, handleUnauthorized } from "@/lib/unauthorized"
import { sessionState } from "@/state/session"
import { navigation } from "@/test/nextNavigation"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))

vi.mock("@/api/session", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/session")>()), getSession: vi.fn() }))

const router = { replace: navigation.replace }

describe("manejo de 401", () => {
  beforeEach(() => {
    sessionState.clear()
    clearIntendedRoute()
  })

  it("no expulsa de una ruta pública cuando nunca hubo sesión", () => {
    navigation.reset("/activar-cuenta?token=abc")

    handleUnauthorized(router)

    expect(navigation.replace).not.toHaveBeenCalled()
    expect(navigation.fullPath).toBe("/activar-cuenta?token=abc")
  })

  it("envía al login cuando una sesión activa caduca", () => {
    navigation.reset("/docente/mis-silabos")
    sessionState.replace({ user: {} } as unknown as Session)

    handleUnauthorized(router)

    expect(navigation.pathname).toBe("/ingresar")
    expect(sessionState.current.value).toBeNull()
    expect(consumeIntendedRoute()).toBe("/docente/mis-silabos")
  })

  it("reacciona al aviso del cliente de la API", () => {
    navigation.reset("/docente/mis-silabos")
    sessionState.replace({ user: {} } as unknown as Session)
    render(<AppEvents />)

    act(() => {
      window.dispatchEvent(new CustomEvent("silabos:unauthorized"))
    })

    expect(navigation.pathname).toBe("/ingresar")
    expect(sessionState.current.value).toBeNull()
  })
})

describe("manejo de sesión sin rol", () => {
  beforeEach(() => sessionState.clear())

  it("no hace nada cuando no hay sesión cargada", () => {
    navigation.reset("/docente/mis-silabos")

    handleRoleRequired(router)

    expect(navigation.pathname).toBe("/docente/mis-silabos")
  })

  it("envía a elegir rol y olvida el rol en memoria", () => {
    navigation.reset("/docente/mis-silabos")
    sessionState.replace({ user: {}, active_role: { id: 1 } } as unknown as Session)

    handleRoleRequired(router)

    expect(navigation.pathname).toBe("/rol")
    expect(sessionState.current.value?.active_role).toBeNull()
  })

  it("reacciona al aviso de rol requerido del cliente de la API", () => {
    navigation.reset("/docente/mis-silabos")
    sessionState.replace({ user: {}, active_role: { id: 1 } } as unknown as Session)
    render(<AppEvents />)

    act(() => {
      window.dispatchEvent(new CustomEvent("silabos:role-required"))
    })

    expect(navigation.pathname).toBe("/rol")
    expect(sessionState.current.value?.active_role).toBeNull()
  })
})

describe("manejo de permiso denegado", () => {
  const withRole = (id: string | null, code = "administrador") => ({ user: {}, active_role: id === null ? null : { id, code }, available_roles: [] }) as unknown as Session

  beforeEach(() => {
    sessionState.clear()
    vi.mocked(getSession).mockReset()
    navigation.reset("/admin/usuarios")
  })

  it("sin sesión con rol no pregunta nada", async () => {
    await handleForbidden(router)
    expect(getSession).not.toHaveBeenCalled()
  })

  it("si el rol en uso sigue vigente se queda donde está", async () => {
    sessionState.replace(withRole("r1"))
    vi.mocked(getSession).mockResolvedValue(withRole("r1"))
    await handleForbidden(router)
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it.each([
    ["pasa al único rol que le queda", withRole("r2", "docente"), "/docente/inicio"],
    ["va a elegir rol si le quedan varios", withRole(null), "/rol"],
  ])("si le quitaron el rol en uso, %s sin cerrar la sesión", async (_case, fresh, destination) => {
    sessionState.replace(withRole("r1"))
    vi.mocked(getSession).mockResolvedValue(fresh)
    render(<AppEvents />)
    await act(async () => {
      window.dispatchEvent(new CustomEvent("silabos:forbidden"))
      window.dispatchEvent(new CustomEvent("silabos:forbidden"))
    })
    expect(getSession).toHaveBeenCalledTimes(1)
    expect(navigation.pathname).toBe(destination)
    expect(sessionState.current.value?.active_role?.id ?? null).toBe(fresh.active_role?.id ?? null)
  })

  it("si no se pudo comprobar, no lo mueve", async () => {
    sessionState.replace(withRole("r1"))
    vi.mocked(getSession).mockRejectedValue(new Error("sin red"))
    await handleForbidden(router)
    expect(navigation.replace).not.toHaveBeenCalled()
  })
})
