import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { getConvocation } from "@/api/convocations"
import { getMallas } from "@/api/career-academics"
import { ConvocationTrackingTable } from "@/components/domain/syllabus/ConvocationTrackingTable"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/career-academics", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/career-academics")>()), getMallas: vi.fn().mockResolvedValue([]) }))
vi.mock("@/components/ui/select", async () => (await import("@/components/domain/academic/curriculum/curriculumTestUtils")).selectStub)
vi.mock("@/api/convocations", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/convocations")>()), getConvocation: vi.fn() }))

const syllabus = (id: string, subject: string, state: string, parallels: string[], malla_id = "m1") => ({
  id, subject, code: `C-${id}`, malla_id, state, stage: null, revision_id: null, returned_by: null, iniciado_en: null, parallels, teachers: ["Docente"],
})

describe("ConvocationTrackingTable", () => {
  it("ordena por asignatura, primer paralelo y estado visible al pulsar los encabezados", async () => {
    vi.mocked(getConvocation).mockResolvedValue({
      convocation: { syllabi: [syllabus("1", "Redes", "borrador", ["B"]), syllabus("2", "Álgebra", "aprobado", ["C", "A"]), syllabus("3", "Bases de datos", "sin_iniciar", ["A"])] },
    } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-1" />)
    await flush()
    const subjects = () => [...document.body.querySelectorAll("tbody tr td:first-child > div:first-child")].map((cell) => cell.textContent)

    expect(subjects()).toEqual(["Redes", "Álgebra", "Bases de datos"])
    fireEvent.click(screen.getByRole("button", { name: "Asignatura" }))
    expect(subjects()).toEqual(["Álgebra", "Bases de datos", "Redes"])
    expect(screen.getByRole("columnheader", { name: "Asignatura" }).getAttribute("aria-sort")).toBe("ascending")
    fireEvent.click(screen.getByRole("button", { name: "Paralelos y docentes" }))
    expect(subjects()).toEqual(["Bases de datos", "Redes", "Álgebra"])
    fireEvent.click(screen.getByRole("button", { name: "Estado" }))
    expect(subjects()).toEqual(["Álgebra", "Redes", "Bases de datos"])
    expect(screen.getByRole("columnheader", { name: "Estado" }).getAttribute("aria-sort")).toBe("ascending")
    expect(screen.getByRole("columnheader", { name: "Asignatura" }).hasAttribute("aria-sort")).toBe(false)
    expect(screen.getByRole("status").textContent).toBe("Ordenado por Estado, ascendente, 3 filas")
  })

  it("solo deja abrir los sílabos enviados: uno en borrador o sin iniciar no se abre, aunque tenga un envío anterior", async () => {
    vi.mocked(getConvocation).mockResolvedValue({
      convocation: {
        syllabi: [
          { ...syllabus("1", "Redes", "borrador", ["A"]), revision_id: "rev-viejo" },
          { ...syllabus("2", "Álgebra", "en_revision", ["A"]), revision_id: "rev-2" },
          syllabus("3", "Bases de datos", "sin_iniciar", ["A"]),
        ],
      },
    } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-1" />)
    await flush()

    const links = [...document.body.querySelectorAll<HTMLAnchorElement>("tbody a")].map((link) => [link.textContent, link.getAttribute("href")])
    expect(links).toEqual([["Álgebra", "/coordinacion/revision/cola/rev-2"]])
  })

  it("deja elegir una malla y solo muestra los sílabos de esa malla", async () => {
    vi.mocked(getMallas).mockResolvedValue([
      { id: "m1", code: "SW-2024", modality: "presencial", cycle_count: 8, state: "vigente", subject_count: 40 },
      { id: "m2", code: "SW-2019", modality: "presencial", cycle_count: 8, state: "cerrada", subject_count: 38 },
    ])
    vi.mocked(getConvocation).mockResolvedValue({
      convocation: { syllabi: [syllabus("1", "Redes", "borrador", ["A"], "m1"), syllabus("2", "Álgebra", "aprobado", ["A"], "m2"), syllabus("3", "Bases de datos", "sin_iniciar", ["A"], "m1")] },
    } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-2" />)
    await flush()
    const subjects = () => [...document.body.querySelectorAll("tbody tr td:first-child > div:first-child")].map((cell) => cell.textContent)

    expect(subjects()).toHaveLength(3)
    expect(screen.getByText("Todas las mallas")).not.toBeNull()
    fireEvent.click(screen.getByText("Malla SW-2019"))
    await flush()
    expect(subjects()).toEqual(["Álgebra"])
    expect(screen.getByRole("button", { name: "Quitar filtro Malla SW-2019" })).not.toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Quitar filtro Malla SW-2019" }))
    await flush()
    expect(subjects()).toHaveLength(3)
  })
})
