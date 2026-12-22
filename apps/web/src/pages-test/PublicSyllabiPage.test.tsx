import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import PublicSyllabiPage from "@/app/(auth)/consultar/page"
import { getPublicCareerSubjects, getPublicFaculties } from "@/api/publicSyllabi"
import { renderWithProviders } from "@/test/render"

const current = { search: "" }

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(current.search), useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }))
vi.mock("@/api/publicSyllabi", () => ({ getPublicFaculties: vi.fn(), getPublicCareerSubjects: vi.fn(), getPublicSyllabusPdf: vi.fn().mockResolvedValue(new Blob(["%PDF"])) }))
vi.mock("@/components/domain/PdfJsViewer", () => ({ PdfJsViewer: ({ title }: { title: string }) => <div data-pdf-double>{title}</div> }))
vi.mock("@/components/AppearanceToggle", () => ({ AppearanceToggle: () => null }))

const period = { code: "ENERO-MAYO 2027", ends_on: "2027-05-28" }

describe("Consulta pública de sílabos", () => {
  beforeEach(() => {
    current.search = ""
    vi.mocked(getPublicFaculties).mockResolvedValue({
      period,
      faculties: [
        { id: "f1", name: "Informática", logo: null, careers: [{ id: "c1", name: "Software", syllabi: 2 }] },
        { id: "f2", name: "Salud", logo: null, careers: [{ id: "c2", name: "Enfermería", syllabi: 0 }] },
        { id: "f3", name: "Jurisprudencia", logo: null, careers: [] },
      ],
    })
    vi.mocked(getPublicCareerSubjects).mockResolvedValue({
      period,
      career: "Software",
      faculty: "Informática",
      logo: null,
      subjects: [
        { key: "a", syllabus: "s1", subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "A", shift: "matutina" },
        { key: "b", syllabus: null, subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "B", shift: "nocturna" },
        { key: "c", syllabus: null, subject: "Redes", code: "SW-B5-001", cycle: 5, parallel: null, shift: null },
      ],
    })
  })

  it("primero salen solo las facultades, con cuántas carreras tienen, y se pueden buscar por una carrera", async () => {
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("link", { name: /Informática/ })).toHaveAttribute("href", "/consultar?facultad=f1")
    expect(screen.getByRole("link", { name: /Jurisprudencia/ })).toHaveTextContent("0 carreras")
    expect(screen.queryByText("Software")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute("href", "/ingresar")
    fireEvent.change(screen.getByLabelText("Buscar facultad o carrera"), { target: { value: "enfermeria" } })
    expect(screen.queryByRole("link", { name: /Informática/ })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Salud/ })).toBeInTheDocument()
  })

  it("dentro de una facultad salen sus carreras, también las que no tienen sílabos", async () => {
    current.search = "facultad=f2"
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("heading", { name: "Salud" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Enfermería/ })).toHaveAttribute("href", "/consultar?carrera=c2")
    expect(screen.getByRole("link", { name: /Enfermería/ })).toHaveTextContent("Aún no hay sílabos")
    expect(screen.queryByText("Software")).not.toBeInTheDocument()
  })

  it("una facultad sin carreras lo dice", async () => {
    current.search = "facultad=f3"
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByText("Todavía no hay carreras")).toBeInTheDocument()
  })

  it("en una carrera salen las materias por ciclo, con sus paralelos y los que no tienen sílabo publicado", async () => {
    current.search = "carrera=c1"
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("link", { name: "Estructuras Discretas, Paralelo A" })).toHaveAttribute("href", "/consultar?carrera=c1&silabo=s1")
    expect(screen.getByRole("region", { name: "Ciclo 1" })).toHaveTextContent("Paralelo B · no publicado")
    expect(screen.getByRole("region", { name: "Ciclo 5" })).toHaveTextContent("No hay sílabo publicado")
    fireEvent.change(screen.getByLabelText("Buscar por materia o código"), { target: { value: "redes" } })
    expect(screen.queryByRole("region", { name: "Ciclo 1" })).not.toBeInTheDocument()
  })

  it("el documento se ve en el visor y se puede descargar", async () => {
    current.search = "carrera=c1&silabo=s1"
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("heading", { name: "Estructuras Discretas" })).toBeInTheDocument()
    expect(await screen.findByText("Sílabo Estructuras Discretas A")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Descargar" })).toBeInTheDocument()
  })
})
