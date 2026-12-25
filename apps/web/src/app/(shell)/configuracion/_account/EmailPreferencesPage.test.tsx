import { fireEvent } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getEmailPreferences, updateEmailPreferences } from "@/api/emailPreferences"
import EmailPreferencesPage from "./EmailPreferencesPage"
import { toast } from "@/lib/toast"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/emailPreferences", () => ({ getEmailPreferences: vi.fn(), updateEmailPreferences: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/layouts/settings/Layout", () => ({ SettingsLayout: ({ children }: { children?: ReactNode }) => <div>{children}</div> }))

const options = [
  { type: "convocatoria.abierta", label: "Periodo académico abierto", description: "Tiene sílabos por elaborar", enabled: true },
  { type: "silabo.aprobado", label: "Sílabo aprobado", description: "Su sílabo quedó aprobado, con el PDF listo", enabled: true },
]
const saveButton = () => [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Guardar")

describe("Configuración › Notificaciones", () => {
  beforeEach(() => {
    vi.mocked(getEmailPreferences).mockResolvedValue({ options })
  })

  it("muestra un interruptor por aviso con su nombre al lado, sin descripción ni botón Guardar, y guarda al momento", async () => {
    vi.mocked(updateEmailPreferences).mockResolvedValue({ options: [options[0]!, { ...options[1]!, enabled: false }] })
    renderWithProviders(<EmailPreferencesPage />)
    await flush()

    expect([...document.body.querySelectorAll("section h2")].map((item) => item.textContent)).toEqual(["Notificaciones"])
    expect(document.body.textContent).toContain("Periodo académico abierto")
    expect(document.body.textContent).not.toContain("Su sílabo quedó aprobado, con el PDF listo")
    expect(saveButton()).toBeUndefined()

    fireEvent.click(document.body.querySelector<HTMLButtonElement>("#email-notice-silabo\\.aprobado")!)
    await flush()

    expect(updateEmailPreferences).toHaveBeenCalledWith({ "convocatoria.abierta": true, "silabo.aprobado": false })
    expect(toast.success).toHaveBeenCalledWith("Avisos por correo guardados")
  })

  it("el resumen diario es un solo interruptor dentro de «Notificaciones», para cualquier rol", async () => {
    const digest = { type: "resumen_diario", label: "Recibir el resumen diario", description: "Le avisa si hay sílabos de su carrera por revisar", enabled: true }
    vi.mocked(getEmailPreferences).mockResolvedValue({ options: [digest] })
    vi.mocked(updateEmailPreferences).mockResolvedValue({ options: [{ ...digest, enabled: false }] })
    renderWithProviders(<EmailPreferencesPage />)
    await flush()

    expect([...document.body.querySelectorAll("section h2")].map((item) => item.textContent)).toEqual(["Notificaciones"])
    expect([...document.body.querySelectorAll('[role="switch"]')].map((item) => item.id)).toEqual(["email-notice-resumen_diario"])
    expect(document.body.querySelector('label[for="email-notice-resumen_diario"]')!.textContent).toBe("Recibir el resumen diario")
    fireEvent.click(document.body.querySelector<HTMLButtonElement>("#email-notice-resumen_diario")!)
    await flush()

    expect(updateEmailPreferences).toHaveBeenCalledWith({ resumen_diario: false })
  })

  it("si su rol no recibe correos, lo dice y no ofrece guardar", async () => {
    vi.mocked(getEmailPreferences).mockResolvedValue({ options: [] })
    renderWithProviders(<EmailPreferencesPage />)
    await flush()

    expect(document.body.textContent).toContain("No hay avisos por correo para su rol")
    expect(saveButton()).toBeUndefined()
  })
})
