import { fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getSession } from "@/api/session"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import CoordinationSupportDocumentsPage from "./CoordinationSupportDocumentsPage"

const panel = vi.hoisted(() => ({ uploadOpen: undefined as boolean | undefined }))

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/components/domain/academic/SupportDocumentsPanel", () => ({
  SupportDocumentsPanel: ({ uploadOpen }: { uploadOpen?: boolean }) => {
    panel.uploadOpen = uploadOpen
    return <div data-testid="support-documents" />
  },
}))

const mountPage = async () => {
  renderWithProviders(<CoordinationSupportDocumentsPage />)
  await flush()
}

describe("Documentos de apoyo de Coordinación", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    navigation.reset("/coordinacion/proyecto-carrera/documentos-apoyo")
    panel.uploadOpen = undefined
    vi.mocked(getSession).mockResolvedValue({ active_role: { code: "coordinador", career_id: "carrera-1" } } as never)
  })

  it("es una pantalla propia, sin pestañas, con su botón para subir", async () => {
    await mountPage()

    expect(document.querySelector('[data-tour="page-header"] h1')?.textContent).toBe("Documentos de apoyo")
    expect(document.querySelector('[role="tab"]')).toBeNull()
    expect(document.querySelector('[data-testid="support-documents"]')).not.toBeNull()

    fireEvent.click([...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Subir documento")!)
    await flush()

    expect(panel.uploadOpen).toBe(true)
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("Administración la abre para una carrera, con sus pestañas y sin salir al inicio", async () => {
    vi.mocked(getSession).mockResolvedValue({ active_role: { code: "administrador" } } as never)
    renderWithProviders(<CoordinationSupportDocumentsPage adminCareer={{ id: "carrera-9", code: "SW", name: "Software" }} />)
    await flush()

    expect(document.querySelector('[data-tour="page-header"] h1')?.textContent).toBe("Documentos de apoyo de Software")
    expect(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Documentos de apoyo")
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("sin carrera de Coordinación vuelve al inicio", async () => {
    vi.mocked(getSession).mockResolvedValue({ active_role: { code: "docente", career_id: null } } as never)
    await mountPage()

    expect(navigation.replace).toHaveBeenCalledWith("/panel")
  })
})
