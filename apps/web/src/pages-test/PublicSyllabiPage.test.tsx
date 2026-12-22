import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import PublicSyllabiPage from "@/app/(auth)/consultar/page"
import { getPublicCareers, getPublicCareerSyllabi } from "@/api/publicSyllabi"
import { renderWithProviders } from "@/test/render"

const current = { search: "" }

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(current.search), useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }))
vi.mock("@/api/publicSyllabi", () => ({ getPublicCareers: vi.fn(), getPublicCareerSyllabi: vi.fn(), getPublicSyllabusPdf: vi.fn().mockResolvedValue(new Blob(["%PDF"])) }))
vi.mock("@/components/domain/PdfJsViewer", () => ({ PdfJsViewer: ({ title }: { title: string }) => <div data-pdf-double>{title}</div> }))
vi.mock("@/components/AppearanceToggle", () => ({ AppearanceToggle: () => null }))

const period = { code: "ENERO-MAYO 2027", ends_on: "2027-05-28" }

describe("Consulta pública de sílabos", () => {
  beforeEach(() => {
    current.search = ""
    vi.mocked(getPublicCareers).mockResolvedValue({ period, careers: [{ id: "c1", name: "Software", faculty: "Informática", syllabi: 2 }, { id: "c2", name: "Enfermería", faculty: "Salud", syllabi: 1 }] })
    vi.mocked(getPublicCareerSyllabi).mockResolvedValue({
      period,
      career: "Software",
      syllabi: [
        { id: "s1", subject: "Algoritmos y Lógica de Programación", code: "SW-B1-001", cycle: 1, parallel: "A", shift: "matutina" },
        { id: "s2", subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "A", shift: "matutina" },
      ],
    })
  })

  it("muestra las carreras del periodo, permite buscarlas sin tildes y ofrece iniciar sesión", async () => {
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("link", { name: /Software/ })).toHaveAttribute("href", "/consultar?carrera=c1")
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute("href", "/ingresar")
    fireEvent.change(screen.getByLabelText("Buscar carrera o facultad"), { target: { value: "enfermeria" } })
    expect(screen.queryByRole("link", { name: /Software/ })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Enfermería/ })).toBeInTheDocument()
  })

  it("sin sílabos aprobados lo dice", async () => {
    vi.mocked(getPublicCareers).mockResolvedValue({ period: null, careers: [] })
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByText("Todavía no hay sílabos aprobados")).toBeInTheDocument()
  })

  it("en una carrera lista sus asignaturas, filtra por código y cada una lleva a su documento", async () => {
    current.search = "carrera=c1"
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("link", { name: "Estructuras Discretas" })).toHaveAttribute("href", "/consultar?carrera=c1&silabo=s2")
    fireEvent.change(screen.getByLabelText("Buscar por asignatura o código"), { target: { value: "001" } })
    expect(screen.queryByRole("link", { name: "Estructuras Discretas" })).not.toBeInTheDocument()
  })

  it("el documento se ve en el visor y se puede descargar", async () => {
    current.search = "carrera=c1&silabo=s2"
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("heading", { name: "Estructuras Discretas" })).toBeInTheDocument()
    expect(await screen.findByText("Sílabo Estructuras Discretas A")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Descargar" })).toBeInTheDocument()
  })
})
