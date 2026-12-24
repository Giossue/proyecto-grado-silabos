import { fireEvent } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_INSTRUCTIONS } from "@silabos/shared/lib/assistantInstructions"
import { ApiError } from "@/api/client"
import { getSystemSettings, updateSystemSettings, type SystemSettings } from "@/api/systemSettings"
import AdminSystemSettingsPage from "./AdminSystemSettingsPage"
import { toast } from "@/lib/toast"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/systemSettings", () => ({ getSystemSettings: vi.fn(), updateSystemSettings: vi.fn(), testSystemConnection: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/layouts/settings/Layout", () => ({ SettingsLayout: ({ children }: { children?: ReactNode }) => <div>{children}</div> }))

const settings = (): SystemSettings => ({
  notifications: { emails: { value: true, source: "entorno" }, digest_time: { value: "08:00", source: "entorno" } },
  library: { driver: { value: "koha", source: "pantalla" }, base_url: { value: "http://biblioteca.ueb.edu.ec", source: "pantalla" } },
  teacher_assistant: { enabled: { value: false, source: "entorno" }, trusted_sites: { value: [], source: "entorno" }, provider: { value: "deepseek", source: "entorno", available: ["deepseek", "gemini"] } },
})

const button = (text: string): HTMLButtonElement[] =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].filter((item) => item.textContent?.trim() === text)
const saveIn = (title: string): HTMLButtonElement => {
  const section = [...document.body.querySelectorAll("section")].find((item) => item.querySelector("h2")?.textContent?.includes(title))!
  return [...section.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === "Guardar")!
}
const setInput = async (id: string, value: string): Promise<void> => {
  fireEvent.change(document.body.querySelector<HTMLInputElement>(`#${id}`)!, { target: { value } })
  await flush()
}
describe("Configuración › Sistema", () => {
  afterEach(() => document.head.querySelectorAll("style[data-exit]").forEach((style) => style.remove()))
  beforeEach(() => {
    vi.resetAllMocks()
    navigation.reset("/admin/configuracion")
    vi.mocked(getSystemSettings).mockResolvedValue(settings())
    vi.mocked(updateSystemSettings).mockResolvedValue(settings())
  })

  it("solo lleva las notificaciones: el asistente tiene su pantalla en el menú", async () => {
    renderWithProviders(<AdminSystemSettingsPage />)
    await flush()

    expect([...document.body.querySelectorAll("section h2")].map((item) => item.textContent)).toEqual(["Notificaciones"])
    expect(document.body.querySelector("#settings-digest-time")).not.toBeNull()
    expect(document.body.querySelector("[data-flow-node]")).toBeNull()
  })

  it("no muestra la biblioteca (Koha): se configura en el servidor", async () => {
    renderWithProviders(<AdminSystemSettingsPage />)
    await flush()

    expect(document.body.textContent).not.toContain("Koha")
    expect([...document.body.querySelectorAll("section h2")].map((item) => item.textContent)).not.toContain("Biblioteca")
    expect(document.body.querySelector('[id^="settings-library"]')).toBeNull()
    expect(button("Probar conexión")).toHaveLength(0)
  })

  const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

  it("las notificaciones se guardan solas, al momento y sin contraseña: no tienen botón «Guardar»", async () => {
    renderWithProviders(<AdminSystemSettingsPage />)
    await flush()
    expect(saveIn("Notificaciones")).toBeUndefined()
    await setInput("settings-digest-time", "07:30")
    expect(updateSystemSettings).not.toHaveBeenCalled()
    await wait(800)
    await flush()

    expect(updateSystemSettings).toHaveBeenCalledWith("notificaciones", { emails: true, digest_time: "07:30" })
    expect(toast.success).toHaveBeenCalledWith("Ajustes guardados")
  })

  it("una hora a medias no se guarda", async () => {
    renderWithProviders(<AdminSystemSettingsPage />)
    await flush()
    await setInput("settings-digest-time", "")
    await wait(800)

    expect(updateSystemSettings).not.toHaveBeenCalled()
  })
})
