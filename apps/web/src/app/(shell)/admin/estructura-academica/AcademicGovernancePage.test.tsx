import { afterEach, describe, expect, it, vi } from "vitest"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import AcademicGovernancePage from "./AcademicGovernancePage"

const api = vi.hoisted(() => ({ getAcademicGovernance: vi.fn(), getSession: vi.fn(), params: {} as Record<string, string> }))
vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => api.params }))
vi.mock("@/api/academic", async (importOriginal) => ({ ...(await importOriginal<object>()), getAcademicGovernance: api.getAcademicGovernance }))
vi.mock("@/api/session", () => ({ getSession: api.getSession }))
vi.mock("@/components/domain/academic/CatalogSection", () => ({ CatalogSection: () => <p>Tarjetas de carreras</p> }))
vi.mock("@/components/domain/academic/FacultyCards", () => ({ FacultyCards: () => <p>Tarjetas de facultades</p> }))
vi.mock("@/components/domain/academic/CatalogRecordDialog", () => ({ CatalogRecordDialog: () => null }))

const governance = { lock_reason: null, catalogs: { faculties: [], careers: [], periods: [] }, options: {} }

afterEach(() => {
  vi.clearAllMocks()
  navigation.reset()
})

describe("AcademicGovernancePage", () => {
  it("la ruta antigua de Periodos redirige a Procesos de sílabos", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.params = { section: "periodos-academicos" }
    renderWithProviders(<AcademicGovernancePage />)
    await flush()

    expect(navigation.replace).toHaveBeenCalledWith("/admin/periodos")
    expect(api.getAcademicGovernance).not.toHaveBeenCalled()
  })

  const labels = (): string[] => [...document.querySelectorAll("button")].map((button) => button.getAttribute("aria-label") ?? button.textContent ?? "")
  const tabs = (): string[] => [...document.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent ?? "")

  it.each([[{}], [{ section: "facultades" }]] as Array<[Record<string, string>]>)(
    "abre en la pestaña Facultades, con las tarjetas y «Crear facultad»: %o",
    async (params) => {
      api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
      api.params = params
      api.getAcademicGovernance.mockResolvedValue(governance)
      renderWithProviders(<AcademicGovernancePage />)
      await flush()

      expect(document.querySelector("h1")?.textContent).toBe("Facultades y carreras")
      expect(tabs()).toEqual(["Facultades", "Carreras"])
      expect(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Facultades")
      expect(document.body.textContent).toContain("Tarjetas de facultades")
      expect(labels()).toContain("Crear facultad")
      expect(labels()).not.toContain("Crear carrera")
      expect(labels()).not.toContain("Importar desde Excel")
    },
  )

  it("la pestaña Carreras muestra las tarjetas, «Importar desde Excel» y «Crear carrera»", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.params = {}
    navigation.reset("/admin/estructura-academica?pestana=carreras")
    api.getAcademicGovernance.mockResolvedValue(governance)
    renderWithProviders(<AcademicGovernancePage />)
    await flush()

    expect(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Carreras")
    expect(document.body.textContent).toContain("Tarjetas de carreras")
    expect(labels()).toContain("Crear carrera")
    expect(labels()).not.toContain("Crear facultad")
    expect(document.body.textContent).toContain("Importar desde Excel")
  })

  it("mientras carga muestra las pestañas y tarjetas de espera", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.params = {}
    let resolve: (value: unknown) => void = () => undefined
    api.getAcademicGovernance.mockReturnValue(new Promise((done) => (resolve = done)))
    renderWithProviders(<AcademicGovernancePage />)
    await flush()

    expect(document.querySelector('[data-skeleton="faculty-cards"]')).not.toBeNull()

    resolve(governance)
    await flush()
    expect(document.querySelector('[data-skeleton="faculty-cards"]')).toBeNull()
  })

  it("no avisa que los cambios de facultad o carrera devuelven sílabos a borrador, ni con un proceso en curso", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.params = {}
    api.getAcademicGovernance.mockResolvedValue({ ...governance, convocation_in_progress: true })
    renderWithProviders(<AcademicGovernancePage />)
    await flush()
    expect(document.body.textContent).not.toContain("Hay un proceso de sílabos en curso")
    expect(document.body.textContent).not.toContain("vuelven a Borrador")
  })
})
