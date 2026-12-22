import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import PublicSyllabiPage from "@/app/(auth)/consultar/page"
import { getPublicCareerSubjects, getPublicFaculties, getPublicSyllabusPdf } from "@/api/publicSyllabi"
import { openPdfWindow, showInPdfWindow } from "@/lib/openPdf"
import { renderWithProviders } from "@/test/render"

const current = { search: "" }

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(current.search), useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }))
vi.mock("@/api/publicSyllabi", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/publicSyllabi")>()), getPublicFaculties: vi.fn(), getPublicCareerSubjects: vi.fn(), getPublicSyllabusPdf: vi.fn() }))
vi.mock("@/lib/openPdf", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/openPdf")>()), openPdfWindow: vi.fn(() => null), showInPdfWindow: vi.fn() }))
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
      curricula: [{ id: "m1", code: "SW-2024", modality: "presencial" }],
      subjects: [
        { curriculum: "m1", key: "a", syllabus: "s1", subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "A", shift: "matutina" },
        { curriculum: "m1", key: "b", syllabus: null, subject: "Estructuras Discretas", code: "SW-B1-003", cycle: 1, parallel: "B", shift: "nocturna" },
        { curriculum: "m1", key: "c", syllabus: null, subject: "Redes", code: "SW-B5-001", cycle: 5, parallel: null, shift: null },
      ],
    })
  })

  it("primero salen solo las facultades, con cuántas carreras tienen y sin buscador", async () => {
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("link", { name: /Informática/ })).toHaveAttribute("href", "/consultar?facultad=f1")
    expect(screen.getByRole("link", { name: /Jurisprudencia/ })).toHaveTextContent("0 carreras")
    expect(screen.queryByText("Software")).not.toBeInTheDocument()
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute("href", "/ingresar")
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

    vi.mocked(getPublicSyllabusPdf).mockResolvedValue(new Blob(["%PDF"]))
    URL.createObjectURL = vi.fn(() => "blob:http://localhost:3000/silabo")
    fireEvent.click(await screen.findByRole("button", { name: "Estructuras Discretas, Paralelo A" }))
    expect(openPdfWindow).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(showInPdfWindow).toHaveBeenCalledExactlyOnceWith(null, "/visor-pdf?archivo=blob%3Ahttp%3A%2F%2Flocalhost%3A3000%2Fsilabo"))
    expect(getPublicSyllabusPdf).toHaveBeenCalledWith("s1")
    expect(screen.getByRole("region", { name: "Ciclo 1" })).toHaveTextContent("Paralelos:AB")
    expect(screen.getByRole("button", { name: "Paralelo B: sílabo no publicado" })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("region", { name: "Ciclo 5" })).toHaveTextContent("No hay sílabo publicado")
    expect(screen.queryByText("SW-B1-003")).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Buscar materia"), { target: { value: "redes" } })
    expect(screen.queryByRole("region", { name: "Ciclo 1" })).not.toBeInTheDocument()
  })

  it("con una sola malla no sale el desplegable, y con dos se ve una malla a la vez", async () => {
    current.search = "carrera=c1"
    const first = renderWithProviders(<PublicSyllabiPage />)
    expect(await screen.findByRole("region", { name: "Ciclo 1" })).toBeInTheDocument()
    expect(screen.queryByRole("combobox", { name: "Malla" })).not.toBeInTheDocument()
    first.unmount()

    vi.mocked(getPublicCareerSubjects).mockResolvedValue({
      period,
      career: "Software",
      faculty: "Informática",
      logo: null,
      curricula: [{ id: "m1", code: "SW-2024", modality: "presencial" }, { id: "m2", code: "SW-2026", modality: "en_linea" }],
      subjects: [
        { curriculum: "m1", key: "a", syllabus: null, subject: "Redes", code: "SW-B1-001", cycle: 1, parallel: "A", shift: null },
        { curriculum: "m2", key: "b", syllabus: null, subject: "Redes en la nube", code: "SW-B1-001", cycle: 1, parallel: "A", shift: null },
      ],
    })
    renderWithProviders(<PublicSyllabiPage />)

    expect(await screen.findByRole("combobox", { name: "Malla" })).toHaveTextContent("Malla SW-2024 · Presencial")
    expect(screen.getByText("Redes")).toBeInTheDocument()
    expect(screen.queryByText("Redes en la nube")).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Malla" }), { key: "ArrowDown" })
    fireEvent.click(await screen.findByRole("option", { name: "Malla SW-2026 · En línea" }))
    expect(screen.getByText("Redes en la nube")).toBeInTheDocument()
    expect(screen.queryByText("Redes")).not.toBeInTheDocument()
  })
})
