import { afterEach, describe, expect, it, vi } from "vitest"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import AcademicGovernancePage from "./AcademicGovernancePage"

const api = vi.hoisted(() => ({ getAcademicGovernance: vi.fn(), getSession: vi.fn() }))
vi.mock("next/navigation", async () => await import("@/test/nextNavigation"))
vi.mock("@/api/academic", async (importOriginal) => ({ ...(await importOriginal<object>()), getAcademicGovernance: api.getAcademicGovernance }))
vi.mock("@/api/session", () => ({ getSession: api.getSession }))
vi.mock("@/components/domain/academic/CatalogSection", () => ({ CatalogSection: () => <p>Tabla de carreras</p> }))
vi.mock("@/components/domain/academic/FacultyCards", () => ({ FacultyCards: () => <p>Tarjetas de facultades</p> }))
vi.mock("@/components/domain/academic/CatalogRecordDialog", () => ({ CatalogRecordDialog: () => null }))

const governance = { lock_reason: null, catalogs: { faculties: [], careers: [], periods: [] }, options: {} }

afterEach(() => {
  vi.clearAllMocks()
  navigation.reset()
})

describe("AcademicGovernancePage", () => {
  const labels = (): string[] => [...document.querySelectorAll("button")].map((button) => button.getAttribute("aria-label") ?? button.textContent ?? "")
  const open = async (view: "facultades" | "carreras"): Promise<void> => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue(governance)
    renderWithProviders(<AcademicGovernancePage view={view} />)
    await flush()
  }

  it("Facultades muestra las tarjetas y «Crear facultad», sin pestañas", async () => {
    await open("facultades")

    expect(document.querySelector("h1")?.textContent).toBe("Facultades")
    expect(document.querySelector('[role="tab"]')).toBeNull()
    expect(document.body.textContent).toContain("Tarjetas de facultades")
    expect(document.body.textContent).not.toContain("Tabla de carreras")
    expect(labels()).toContain("Crear facultad")
    expect(labels()).not.toContain("Crear carrera")
    expect(labels()).not.toContain("Más acciones")
  })

  it("Carreras muestra la tabla, el menú de tres puntos con «Importación masiva» y «Crear carrera», sin pestañas", async () => {
    await open("carreras")

    expect(document.querySelector("h1")?.textContent).toBe("Carreras")
    expect(document.querySelector('[role="tab"]')).toBeNull()
    expect(document.body.textContent).toContain("Tabla de carreras")
    expect(document.body.textContent).not.toContain("Tarjetas de facultades")
    expect(labels()).toContain("Crear carrera")
    expect(labels()).not.toContain("Crear facultad")
    expect(labels()).toContain("Más acciones")
    expect(labels()).not.toContain("Importar desde Excel")
  })

  it("mientras carga muestra la espera de cada pantalla", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    let resolve: (value: unknown) => void = () => undefined
    api.getAcademicGovernance.mockReturnValue(new Promise((done) => (resolve = done)))
    renderWithProviders(<AcademicGovernancePage view="facultades" />)
    await flush()

    expect(document.querySelector('[data-skeleton="faculty-cards"]')).not.toBeNull()

    resolve(governance)
    await flush()
    expect(document.querySelector('[data-skeleton="faculty-cards"]')).toBeNull()
  })

  it("no avisa que los cambios de facultad o carrera devuelven sílabos a borrador, ni con un proceso en curso", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ ...governance, convocation_in_progress: true })
    renderWithProviders(<AcademicGovernancePage view="facultades" />)
    await flush()
    expect(document.body.textContent).not.toContain("Hay un proceso de sílabos en curso")
    expect(document.body.textContent).not.toContain("vuelven a Borrador")
  })
})
